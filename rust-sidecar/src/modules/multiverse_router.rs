//! Quantum Speculative Reality Engine - Multiverse & Wormhole Router
//!
//! Inspired by high-dimensional spacetime topology, this module implements:
//! 1. **Reality Forks**: Speculative Copy-on-Write (CoW) state branches for safe "What-If" evaluations.
//! 2. **Wave Function Collapse**: Evaluates parallel outcomes and commits only the optimal timeline.
//! 3. **Traversable Wormholes**: Zero-copy capability-based communication channels between isolated sandboxes.
//! 4. **Quantum Phase Resonance**: Hyper-dimensional phase indexing for near-instant agent/context routing.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Quantum Phase Vector in high-dimensional Hilbert space (normalized representation)
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct QuantumPhase {
    pub dimension_id: String,
    pub phase_angle: f64,           // [0.0, 2π]
    pub resonance_vector: Vec<f64>, // Normalized hyper-dimensional vector
    pub coherence: f64,             // [0.0, 1.0] Quantum coherence metric
}

impl QuantumPhase {
    pub fn new(dimension_id: &str, resonance_vector: Vec<f64>) -> Self {
        let norm_sq: f64 = resonance_vector.iter().map(|v| v * v).sum();
        let coherence = if norm_sq > 0.0 {
            (1.0 / (1.0 + norm_sq.sqrt())).min(1.0)
        } else {
            1.0
        };

        let mut hasher = Sha256::new();
        hasher.update(dimension_id.as_bytes());
        for val in &resonance_vector {
            hasher.update(val.to_be_bytes());
        }
        let hash = hasher.finalize();
        let phase_angle =
            ((hash[0] as f64 / 255.0) * std::f64::consts::TAU) % std::f64::consts::TAU;

        Self {
            dimension_id: dimension_id.to_string(),
            phase_angle,
            resonance_vector,
            coherence,
        }
    }

    /// Compute phase similarity (resonance overlap) between two quantum phases
    pub fn resonance_overlap(&self, other: &QuantumPhase) -> f64 {
        let phase_diff = (self.phase_angle - other.phase_angle).abs();
        let angular_resonance = (phase_diff.cos() + 1.0) / 2.0;

        let dot_product: f64 = self
            .resonance_vector
            .iter()
            .zip(other.resonance_vector.iter())
            .map(|(a, b)| a * b)
            .sum();

        let norm_a: f64 = self
            .resonance_vector
            .iter()
            .map(|v| v * v)
            .sum::<f64>()
            .sqrt();
        let norm_b: f64 = other
            .resonance_vector
            .iter()
            .map(|v| v * v)
            .sum::<f64>()
            .sqrt();

        let vector_similarity = if norm_a > 0.0 && norm_b > 0.0 {
            let similarity = dot_product / (norm_a * norm_b);
            if similarity.is_nan() {
                0.0
            } else {
                similarity.clamp(0.0, 1.0)
            }
        } else {
            0.0
        };

        (angular_resonance * 0.4 + vector_similarity * 0.6) * self.coherence.min(other.coherence)
    }
}

/// A speculative reality branch representing an isolated state simulation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RealityBranch {
    pub branch_id: String,
    pub parent_timeline: String,
    pub phase: QuantumPhase,
    pub state_snapshot: serde_json::Value,
    pub entropy_score: f64,   // Lower is more stable/predictable
    pub stability_index: f64, // [0.0, 1.0] System survival probability
    pub created_at: DateTime<Utc>,
    pub execution_log: Vec<String>,
    pub collapsed: bool,
}

impl RealityBranch {
    pub fn new(
        branch_id: String,
        parent_timeline: String,
        phase: QuantumPhase,
        initial_state: serde_json::Value,
    ) -> Self {
        Self {
            branch_id,
            parent_timeline,
            phase,
            state_snapshot: initial_state,
            entropy_score: 0.01,
            stability_index: 0.99,
            created_at: Utc::now(),
            execution_log: vec!["Branch materialized from parent timeline".to_string()],
            collapsed: false,
        }
    }

    /// Apply speculative mutation to the branch
    pub fn mutate(
        &mut self,
        action_name: &str,
        delta_state: serde_json::Value,
        added_entropy: f64,
    ) {
        if let (Some(base), Some(delta)) =
            (self.state_snapshot.as_object_mut(), delta_state.as_object())
        {
            for (k, v) in delta {
                base.insert(k.clone(), v.clone());
            }
        } else {
            self.state_snapshot = delta_state;
        }

        self.entropy_score = (self.entropy_score + added_entropy).max(0.0);
        self.stability_index = (1.0 / (1.0 + self.entropy_score)).clamp(0.0, 1.0);
        self.execution_log.push(format!(
            "Mutated [{action_name}] | Stability: {:.4}",
            self.stability_index
        ));
    }
}

/// Traversable Wormhole Payload
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WormholeTransit {
    pub transit_id: String,
    pub source_dimension: String,
    pub target_dimension: String,
    pub capability_token: String,
    pub payload: serde_json::Value,
    pub checksum: String,
    pub timestamp: DateTime<Utc>,
}

/// The Multiverse & Wormhole Router Engine
pub struct MultiverseRouter {
    pub active_realities: Arc<RwLock<HashMap<String, RealityBranch>>>,
    pub phase_registry: Arc<RwLock<HashMap<String, QuantumPhase>>>,
}

impl Default for MultiverseRouter {
    fn default() -> Self {
        Self::new()
    }
}

impl MultiverseRouter {
    pub fn new() -> Self {
        let mut initial_realities = HashMap::new();
        let mut initial_phases = HashMap::new();

        // Prime Timeline (C-137)
        let prime_phase = QuantumPhase::new("prime-c137", vec![1.0, 0.0, 0.0, 0.5]);
        let prime_branch = RealityBranch::new(
            "prime-c137".to_string(),
            "root".to_string(),
            prime_phase.clone(),
            serde_json::json!({ "timeline": "prime", "status": "active" }),
        );

        initial_phases.insert("prime-c137".to_string(), prime_phase);
        initial_realities.insert("prime-c137".to_string(), prime_branch);

        Self {
            active_realities: Arc::new(RwLock::new(initial_realities)),
            phase_registry: Arc::new(RwLock::new(initial_phases)),
        }
    }

    /// Fork reality: Creates an isolated speculative timeline
    pub async fn fork_reality(
        &self,
        parent_id: &str,
        branch_name: &str,
        resonance_features: Vec<f64>,
    ) -> Result<RealityBranch, String> {
        let realities = self.active_realities.read().await;
        let parent = realities
            .get(parent_id)
            .ok_or_else(|| format!("Parent reality '{}' does not exist", parent_id))?;

        let branch_id = format!(
            "{}-{}-{}",
            parent_id,
            branch_name,
            Utc::now().timestamp_millis()
        );
        let phase = QuantumPhase::new(&branch_id, resonance_features);

        let branch = RealityBranch::new(
            branch_id.clone(),
            parent_id.to_string(),
            phase.clone(),
            parent.state_snapshot.clone(),
        );

        drop(realities);

        let mut write_realities = self.active_realities.write().await;
        let mut write_phases = self.phase_registry.write().await;

        write_phases.insert(branch_id.clone(), phase);
        write_realities.insert(branch_id.clone(), branch.clone());

        Ok(branch)
    }

    /// Collapse wave function: Evaluates candidate branches and selects the one with maximum stability
    pub async fn collapse_wave_function(
        &self,
        candidate_branch_ids: &[String],
    ) -> Result<RealityBranch, String> {
        if candidate_branch_ids.is_empty() {
            return Err("No candidate branches provided for collapse".to_string());
        }

        let mut realities = self.active_realities.write().await;

        let mut best_branch: Option<RealityBranch> = None;
        let mut highest_stability = -1.0;

        for id in candidate_branch_ids {
            if let Some(branch) = realities.get_mut(id) {
                if !branch.collapsed && branch.stability_index > highest_stability {
                    highest_stability = branch.stability_index;
                    best_branch = Some(branch.clone());
                }
            }
        }

        let winner = best_branch.ok_or_else(|| "No viable candidate branch found".to_string())?;

        // Mark unselected branches as collapsed/pruned
        for id in candidate_branch_ids {
            if let Some(b) = realities.get_mut(id) {
                b.collapsed = true;
            }
        }

        Ok(winner)
    }

    /// Open a zero-copy capability-verified wormhole transit between dimensions
    pub async fn transit_wormhole(
        &self,
        source_dim: &str,
        target_dim: &str,
        payload: serde_json::Value,
    ) -> Result<WormholeTransit, String> {
        let phases = self.phase_registry.read().await;

        let src_phase = phases
            .get(source_dim)
            .ok_or_else(|| format!("Source dimension '{}' not found", source_dim))?;
        let tgt_phase = phases
            .get(target_dim)
            .ok_or_else(|| format!("Target dimension '{}' not found", target_dim))?;

        let resonance = src_phase.resonance_overlap(tgt_phase);
        if resonance < 0.1 {
            return Err(format!(
                "Phase de-synchronization too high (resonance: {:.4} < 0.1000). Wormhole unstable.",
                resonance
            ));
        }

        let mut hasher = Sha256::new();
        let payload_str = payload.to_string();
        hasher.update(payload_str.as_bytes());
        hasher.update(source_dim.as_bytes());
        hasher.update(target_dim.as_bytes());
        let checksum = format!("{:x}", hasher.finalize());

        let capability_token = format!("cap_{}_{}", source_dim, &checksum[..12]);

        Ok(WormholeTransit {
            transit_id: format!("wh_{}", Utc::now().timestamp_micros()),
            source_dimension: source_dim.to_string(),
            target_dimension: target_dim.to_string(),
            capability_token,
            payload,
            checksum,
            timestamp: Utc::now(),
        })
    }

    /// Query optimal dimension by resonance matching against a target query vector
    pub async fn find_resonant_dimension(&self, query_vector: &[f64]) -> Option<(String, f64)> {
        let query_phase = QuantumPhase::new("query", query_vector.to_vec());
        let phases = self.phase_registry.read().await;

        let mut best_match: Option<(String, f64)> = None;
        let mut max_resonance = -1.0;

        for (dim_id, phase) in phases.iter() {
            let res = query_phase.resonance_overlap(phase);
            if res > max_resonance {
                max_resonance = res;
                best_match = Some((dim_id.clone(), res));
            }
        }

        best_match
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_reality_fork_and_mutation() {
        let router = MultiverseRouter::new();
        let fork = router
            .fork_reality("prime-c137", "experimental", vec![0.9, 0.1, 0.0])
            .await
            .expect("Fork failed");

        assert_eq!(fork.parent_timeline, "prime-c137");
        assert!(fork.stability_index > 0.9);

        let mut realities = router.active_realities.write().await;
        let branch = realities.get_mut(&fork.branch_id).unwrap();
        branch.mutate(
            "add_security_firewall",
            serde_json::json!({ "firewall": "active" }),
            0.02,
        );

        assert!(branch.stability_index > 0.8);
        assert_eq!(branch.state_snapshot["firewall"], "active");
    }

    #[tokio::test]
    async fn test_wave_function_collapse() {
        let router = MultiverseRouter::new();
        let branch_a = router
            .fork_reality("prime-c137", "alpha", vec![0.8, 0.2])
            .await
            .unwrap();
        let branch_b = router
            .fork_reality("prime-c137", "beta", vec![0.3, 0.7])
            .await
            .unwrap();

        // Mutate branch A with high entropy (instability)
        {
            let mut realities = router.active_realities.write().await;
            realities.get_mut(&branch_a.branch_id).unwrap().mutate(
                "unstable_op",
                serde_json::json!({}),
                5.0,
            );
        }

        let candidates = vec![branch_a.branch_id.clone(), branch_b.branch_id.clone()];
        let winner = router.collapse_wave_function(&candidates).await.unwrap();

        assert_eq!(winner.branch_id, branch_b.branch_id);
    }

    #[tokio::test]
    async fn test_wormhole_transit() {
        let router = MultiverseRouter::new();
        let dest = router
            .fork_reality("prime-c137", "dest", vec![1.0, 0.0, 0.0, 0.5])
            .await
            .unwrap();

        let transit = router
            .transit_wormhole(
                "prime-c137",
                &dest.branch_id,
                serde_json::json!({ "secret_message": "quantum_entangled" }),
            )
            .await
            .expect("Wormhole transit failed");

        assert_eq!(transit.source_dimension, "prime-c137");
        assert!(!transit.checksum.is_empty());
    }
}
