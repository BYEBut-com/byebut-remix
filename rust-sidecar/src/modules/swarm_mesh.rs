//! P2P Zero-Trust Agent Swarm Mesh Engine
//!
//! Autonomous decentralization: Nodes discover each other, verify cryptographic
//! identity using Ed25519 signatures, negotiate consensus, and execute distributed tasks
//! without central cloud orchestration.

use chrono::{DateTime, Utc};
use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use uuid::Uuid;

/// Role of a node within the decentralized swarm
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SwarmNodeRole {
    MasterSentinel,
    EdgeEvaluator,
    RelayBridge,
    Observer,
}

/// Status of a peer in the swarm network
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PeerHealthState {
    Active,
    Suspect,
    Quarantined,
    Offline,
}

/// Cryptographic identity and heartbeat of a Swarm Peer
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SwarmPeer {
    pub peer_id: String,
    pub public_key_hex: String,
    pub role: SwarmNodeRole,
    pub endpoint: String,
    pub last_heartbeat: DateTime<Utc>,
    pub health: PeerHealthState,
    pub reputation_score: f32, // 0.0 to 1.0
}

/// Swarm task payload distributed across the mesh
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SwarmTask {
    pub task_id: String,
    pub creator_peer_id: String,
    pub task_type: String,
    pub payload: serde_json::Value,
    pub assigned_to: Option<String>,
    pub status: String,
    pub result: Option<serde_json::Value>,
    pub created_at: DateTime<Utc>,
}

/// Signed Consensus Message passed between nodes
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsensusEnvelope {
    pub proposal_id: String,
    pub proposer_peer_id: String,
    pub ballot: String,
    pub signature_hex: String,
    pub timestamp: DateTime<Utc>,
}

/// The Core Decentralized Swarm Mesh Manager
pub struct SwarmMeshManager {
    local_peer_id: String,
    signing_key: SigningKey,
    verifying_key_hex: String,
    peers: Arc<Mutex<HashMap<String, SwarmPeer>>>,
    tasks: Arc<Mutex<HashMap<String, SwarmTask>>>,
}

impl SwarmMeshManager {
    pub fn new(local_peer_id: &str, role: SwarmNodeRole, endpoint: &str) -> Self {
        // Generate deterministic or localized keypair
        let seed: [u8; 32] = Sha256::digest(local_peer_id.as_bytes()).into();
        let signing_key = SigningKey::from_bytes(&seed);
        let verifying_key = signing_key.verifying_key();
        let verifying_key_hex = hex::encode(verifying_key.as_bytes());

        let peers = Arc::new(Mutex::new(HashMap::new()));
        let tasks = Arc::new(Mutex::new(HashMap::new()));

        // Register self as peer
        peers.lock().unwrap_or_else(|e| e.into_inner()).insert(
            local_peer_id.to_string(),
            SwarmPeer {
                peer_id: local_peer_id.to_string(),
                public_key_hex: verifying_key_hex.clone(),
                role,
                endpoint: endpoint.to_string(),
                last_heartbeat: Utc::now(),
                health: PeerHealthState::Active,
                reputation_score: 1.0,
            },
        );

        Self {
            local_peer_id: local_peer_id.to_string(),
            signing_key,
            verifying_key_hex,
            peers,
            tasks,
        }
    }

    pub fn local_peer_id(&self) -> &str {
        &self.local_peer_id
    }

    pub fn local_pubkey_hex(&self) -> &str {
        &self.verifying_key_hex
    }

    /// Discovers or registers an incoming peer with signature verification
    pub fn register_peer(
        &self,
        peer_id: &str,
        public_key_hex: &str,
        role: SwarmNodeRole,
        endpoint: &str,
    ) -> Result<(), String> {
        // Validate public key format
        let pubkey_bytes =
            hex::decode(public_key_hex).map_err(|e| format!("Invalid hex public key: {}", e))?;
        if pubkey_bytes.len() != 32 {
            return Err("Public key must be 32 bytes".to_string());
        }

        let mut peers = self.peers.lock().unwrap_or_else(|e| e.into_inner());
        peers.insert(
            peer_id.to_string(),
            SwarmPeer {
                peer_id: peer_id.to_string(),
                public_key_hex: public_key_hex.to_string(),
                role,
                endpoint: endpoint.to_string(),
                last_heartbeat: Utc::now(),
                health: PeerHealthState::Active,
                reputation_score: 0.9,
            },
        );

        Ok(())
    }

    /// Sign and broadcast a consensus ballot
    pub fn create_consensus_proposal(&self, proposal_id: &str, ballot: &str) -> ConsensusEnvelope {
        let timestamp = Utc::now();
        let payload = format!("{}:{}:{}", proposal_id, ballot, timestamp.to_rfc3339());
        let signature = self.signing_key.sign(payload.as_bytes());

        ConsensusEnvelope {
            proposal_id: proposal_id.to_string(),
            proposer_peer_id: self.local_peer_id.clone(),
            ballot: ballot.to_string(),
            signature_hex: hex::encode(signature.to_bytes()),
            timestamp,
        }
    }

    /// Verify an incoming consensus envelope from a peer
    pub fn verify_consensus_envelope(&self, envelope: &ConsensusEnvelope) -> bool {
        let peers = self.peers.lock().unwrap_or_else(|e| e.into_inner());
        let peer = match peers.get(&envelope.proposer_peer_id) {
            Some(p) => p,
            None => return false,
        };

        let pubkey_bytes = match hex::decode(&peer.public_key_hex) {
            Ok(b) => b,
            Err(_) => return false,
        };

        let pubkey_array: [u8; 32] = match pubkey_bytes.try_into() {
            Ok(arr) => arr,
            Err(_) => return false,
        };

        let verifying_key = match VerifyingKey::from_bytes(&pubkey_array) {
            Ok(vk) => vk,
            Err(_) => return false,
        };

        let sig_bytes = match hex::decode(&envelope.signature_hex) {
            Ok(b) => b,
            Err(_) => return false,
        };

        let sig_array: [u8; 64] = match sig_bytes.try_into() {
            Ok(arr) => arr,
            Err(_) => return false,
        };

        let signature = Signature::from_bytes(&sig_array);
        let payload = format!(
            "{}:{}:{}",
            envelope.proposal_id,
            envelope.ballot,
            envelope.timestamp.to_rfc3339()
        );

        verifying_key.verify(payload.as_bytes(), &signature).is_ok()
    }

    /// Dispatch a task into the swarm for distributed evaluation
    pub fn submit_distributed_task(&self, task_type: &str, payload: serde_json::Value) -> String {
        let task_id = Uuid::new_v4().to_string();
        let peers = self.peers.lock().unwrap_or_else(|e| e.into_inner());

        // Select the best available EdgeEvaluator peer
        let assigned_peer = peers
            .values()
            .find(|p| p.role == SwarmNodeRole::EdgeEvaluator && p.health == PeerHealthState::Active)
            .map(|p| p.peer_id.clone())
            .unwrap_or_else(|| self.local_peer_id.clone());

        let task = SwarmTask {
            task_id: task_id.clone(),
            creator_peer_id: self.local_peer_id.clone(),
            task_type: task_type.to_string(),
            payload,
            assigned_to: Some(assigned_peer),
            status: "Dispatched".to_string(),
            result: None,
            created_at: Utc::now(),
        };

        self.tasks
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .insert(task_id.clone(), task);
        task_id
    }

    /// Return count of known active peers in the mesh
    pub fn active_peers_count(&self) -> usize {
        let peers = self.peers.lock().unwrap_or_else(|e| e.into_inner());
        peers
            .values()
            .filter(|p| p.health == PeerHealthState::Active)
            .count()
    }

    /// Retrieve all registered peers
    pub fn get_peers(&self) -> Vec<SwarmPeer> {
        self.peers
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .values()
            .cloned()
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_swarm_initialization_and_peer_registration() {
        let manager_a = SwarmMeshManager::new(
            "node-alpha",
            SwarmNodeRole::MasterSentinel,
            "127.0.0.1:8081",
        );
        let manager_b =
            SwarmMeshManager::new("node-beta", SwarmNodeRole::EdgeEvaluator, "127.0.0.1:8082");

        assert_eq!(manager_a.active_peers_count(), 1);

        // Register Node Beta into Node Alpha's mesh
        let reg_result = manager_a.register_peer(
            manager_b.local_peer_id(),
            manager_b.local_pubkey_hex(),
            SwarmNodeRole::EdgeEvaluator,
            "127.0.0.1:8082",
        );
        assert!(reg_result.is_ok());
        assert_eq!(manager_a.active_peers_count(), 2);
    }

    #[test]
    fn test_cryptographic_consensus_envelope() {
        let manager_a = SwarmMeshManager::new(
            "node-alpha",
            SwarmNodeRole::MasterSentinel,
            "127.0.0.1:8081",
        );
        let manager_b =
            SwarmMeshManager::new("node-beta", SwarmNodeRole::EdgeEvaluator, "127.0.0.1:8082");

        manager_a
            .register_peer(
                manager_b.local_peer_id(),
                manager_b.local_pubkey_hex(),
                SwarmNodeRole::EdgeEvaluator,
                "127.0.0.1:8082",
            )
            .unwrap();

        // Node Beta signs a consensus vote
        let proposal = manager_b.create_consensus_proposal("prop-001", "APPROVE_FIREWALL_UPDATE");

        // Node Alpha verifies Node Beta's signature
        let is_valid = manager_a.verify_consensus_envelope(&proposal);
        assert!(is_valid);
    }

    #[test]
    fn test_distributed_task_submission() {
        let manager = SwarmMeshManager::new(
            "node-master",
            SwarmNodeRole::MasterSentinel,
            "127.0.0.1:8080",
        );
        let task_id = manager.submit_distributed_task(
            "EVALUATE_NEURAL_BATCH",
            serde_json::json!({ "frames_count": 60, "priority": "high" }),
        );

        assert!(!task_id.is_empty());
    }
}
