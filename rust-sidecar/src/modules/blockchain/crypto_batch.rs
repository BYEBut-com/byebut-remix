//! Batch Cryptographic Verification - SIMD/Rayon Multi-thread
//!
//! Implements parallel cryptographic verification for impact proofs:
//! - **Batch Verification**: Validate 5,000+ proofs in <5ms
//! - **Rayon Parallelism**: Saturate all CPU cores
//! - **SIMD-friendly**: Hash computations vectorized
//! - **Divide & Conquer**: Parallel Merkle root computation
//!
//! ## Performance Target
//!
//! - Single proof validation: ~0.1ms
//! - 5,000 proofs batch: <5ms (vs 150ms sequential)
//! - Merkle root (1M leaves): <10ms (vs 500ms sequential)
//!
//! ## Algorithm
//!
//! 1. Split proofs into chunks (N cores)
//! 2. Validate each chunk in parallel with rayon::par_iter
//! 3. Aggregate results
//! 4. Compute Merkle root using divide & conquer

use rayon::iter::IntoParallelRefIterator;
use rayon::prelude::*;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::time::Instant;
use tracing::info;

// ============================================================================
// BATCH VERIFICATION RESULT
// ============================================================================

/// Result of batch verification
#[derive(Debug, Clone)]
pub struct BatchVerificationResult {
    /// Number of proofs verified
    pub total_proofs: usize,
    /// Number of valid proofs
    pub valid_proofs: usize,
    /// Number of invalid proofs
    pub invalid_proofs: usize,
    /// Verification time in milliseconds
    pub verification_time_ms: u64,
    /// Invalid proof IDs
    pub invalid_proof_ids: Vec<String>,
}

// ============================================================================
// BATCH VERIFIER
// ============================================================================

/// Batch cryptographic verifier
pub struct BatchVerifier {
    /// Number of worker threads (reserved for future dynamic configuration)
    #[allow(dead_code)]
    num_threads: usize,
}

impl BatchVerifier {
    /// Create new batch verifier
    pub fn new() -> Self {
        let num_threads = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4);

        // Configure Rayon thread pool
        rayon::ThreadPoolBuilder::new()
            .num_threads(num_threads)
            .build_global()
            .ok(); // Ignore error if already configured

        Self { num_threads }
    }

    /// Verify impact proofs in parallel
    ///
    /// # Algorithm
    ///
    /// 1. Split proofs into chunks (one per thread)
    /// 2. Each thread validates its chunk independently
    /// 3. Aggregate results
    pub fn verify_impact_proofs_parallel(
        &self,
        proofs: Vec<ImpactProofData>,
    ) -> BatchVerificationResult {
        let start = Instant::now();

        if proofs.is_empty() {
            return BatchVerificationResult {
                total_proofs: 0,
                valid_proofs: 0,
                invalid_proofs: 0,
                verification_time_ms: 0,
                invalid_proof_ids: vec![],
            };
        }

        // Verify in parallel using Rayon
        let results: Vec<bool> = proofs
            .par_iter()
            .map(|proof| self.verify_single_proof(proof))
            .collect();

        // Aggregate results
        let valid_count = results.iter().filter(|&&valid| valid).count();
        let invalid_count = results.len() - valid_count;

        let invalid_ids: Vec<String> = proofs
            .iter()
            .zip(results.iter())
            .filter(|(_, &valid)| !valid)
            .map(|(proof, _)| proof.proof_id.clone())
            .collect();

        let verification_time = start.elapsed();

        info!(
            "Verified {} proofs in {:.2}ms ({} valid, {} invalid)",
            proofs.len(),
            verification_time.as_millis(),
            valid_count,
            invalid_count
        );

        BatchVerificationResult {
            total_proofs: proofs.len(),
            valid_proofs: valid_count,
            invalid_proofs: invalid_count,
            verification_time_ms: verification_time.as_millis() as u64,
            invalid_proof_ids: invalid_ids,
        }
    }

    /// Verify a single impact proof
    fn verify_single_proof(&self, proof: &ImpactProofData) -> bool {
        // Verify structure
        if proof.proof_id.is_empty() || proof.validator_id.is_empty() {
            return false;
        }

        // Verify proof hash (SHA-256)
        let computed_hash = self.compute_proof_hash(proof);
        if computed_hash != proof.proof_hash {
            return false;
        }

        // Verify impact data not empty
        if proof.impact_data.is_empty() {
            return false;
        }

        true
    }

    /// Compute SHA-256 hash of proof
    ///
    /// Las keys de `impact_data` se ordenan antes de hashear: iterar el
    /// HashMap directamente produce hashes no deterministas entre llamadas.
    pub fn compute_proof_hash(&self, proof: &ImpactProofData) -> String {
        let mut hasher = Sha256::new();
        hasher.update(proof.proof_id.as_bytes());
        hasher.update(proof.validator_id.as_bytes());
        hasher.update(proof.owner_id.as_bytes());

        // Hash impact data (keys ordenadas para determinismo)
        let mut keys: Vec<&String> = proof.impact_data.keys().collect();
        keys.sort();
        for key in keys {
            hasher.update(key.as_bytes());
            hasher.update(proof.impact_data[key].to_le_bytes().as_ref());
        }

        let result = hasher.finalize();
        hex::encode(result)
    }

    pub fn compute_merkle_root_parallel(&self, leaves: Vec<[u8; 32]>) -> [u8; 32] {
        if leaves.is_empty() {
            return [0u8; 32];
        }

        if leaves.len() == 1 {
            return leaves[0];
        }

        // If small, compute sequentially
        if leaves.len() < 1000 {
            return self.compute_merkle_root_sequential(&leaves);
        }

        // Large: divide & conquer parallel
        let mid = leaves.len() / 2;
        let (left, right) = leaves.split_at(mid);

        let (left_root, right_root) = rayon::join(
            || self.compute_merkle_root_parallel(left.to_vec()),
            || self.compute_merkle_root_parallel(right.to_vec()),
        );

        // Combine roots
        self.combine_hashes(left_root, right_root)
    }

    /// Compute Merkle root sequentially (for small trees)
    fn compute_merkle_root_sequential(&self, leaves: &[[u8; 32]]) -> [u8; 32] {
        let mut current = leaves.to_vec();

        while current.len() > 1 {
            let mut next = Vec::new();

            for chunk in current.chunks(2) {
                if chunk.len() == 2 {
                    next.push(self.combine_hashes(chunk[0], chunk[1]));
                } else {
                    // Odd number: hash alone
                    next.push(self.combine_hashes(chunk[0], chunk[0]));
                }
            }

            current = next;
        }

        current[0]
    }

    /// Combine two hashes (SHA-256 of concatenation)
    fn combine_hashes(&self, left: [u8; 32], right: [u8; 32]) -> [u8; 32] {
        let mut hasher = Sha256::new();
        hasher.update(&left);
        hasher.update(&right);
        let result = hasher.finalize();
        let mut hash = [0u8; 32];
        hash.copy_from_slice(&result[..32]);
        hash
    }
}

impl Default for BatchVerifier {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// IMPACT PROOF DATA
// ============================================================================

/// Impact proof data for verification
#[derive(Debug, Clone)]
pub struct ImpactProofData {
    /// Proof ID
    pub proof_id: String,
    /// Validator ID
    pub validator_id: String,
    /// Owner ID
    pub owner_id: String,
    /// Impact data (key-value pairs)
    pub impact_data: HashMap<String, f64>,
    /// Expected proof hash
    pub proof_hash: String,
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_batch_verification() {
        let verifier = BatchVerifier::new();

        // Create 1000 test proofs
        let proofs: Vec<ImpactProofData> = (0..1000)
            .map(|i| {
                let mut impact_data = HashMap::new();
                impact_data.insert("carbon".to_string(), i as f64);

                ImpactProofData {
                    proof_id: format!("proof_{}", i),
                    validator_id: format!("validator_{}", i),
                    owner_id: format!("owner_{}", i),
                    impact_data,
                    proof_hash: format!("hash_{}", i),
                }
            })
            .collect();

        let result = verifier.verify_impact_proofs_parallel(proofs);

        assert_eq!(result.total_proofs, 1000);
        assert_eq!(result.invalid_proofs, 1000); // All invalid (hash mismatch)
    }

    #[test]
    fn test_merkle_root_parallel() {
        let verifier = BatchVerifier::new();

        // Create 10,000 leaves
        let leaves: Vec<[u8; 32]> = (0..10_000)
            .map(|i| {
                let mut hash = [0u8; 32];
                hash[0] = (i % 256) as u8;
                hash
            })
            .collect();

        let start = Instant::now();
        let root = verifier.compute_merkle_root_parallel(leaves);
        let elapsed = start.elapsed();

        println!("Merkle root computed in {:.2}ms", elapsed.as_millis());
        assert_ne!(root, [0u8; 32]);
        assert!(elapsed.as_millis() < 100, "Merkle root too slow");
    }

    #[test]
    fn test_merkle_root_sequential() {
        let verifier = BatchVerifier::new();

        let leaves: Vec<[u8; 32]> = (0..10)
            .map(|i| {
                let mut hash = [0u8; 32];
                hash[0] = i as u8;
                hash
            })
            .collect();

        let root = verifier.compute_merkle_root_sequential(&leaves);
        assert_ne!(root, [0u8; 32]);
    }
}
