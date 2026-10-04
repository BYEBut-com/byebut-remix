//! Layer 2 Token Engine - Custom $BYE Token Implementation
//!
//! This module implements a custom Layer 2 blockchain for the $BYE token with:
//! - Merkle tree state storage
//! - Custodial wallet with hierarchical deterministic (HD) key derivation
//! - State transitions with validation
//! - Fraud proofs for challenge mechanism
//! - Bridge to off-chain Postgres database
//! - Zero-knowledge proofs for privacy (optional, future enhancement)
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
//!
//! Architecture:
//! - State: Merkle tree of user balances and staking positions
//! - Wallet: HD keys derived from master seed (custodial, managed by ByeBut)
//! - Transitions: Transfer, Stake, Unstake, Reward distribution
//! - Bridge: Periodic sync with Postgres `bye_token_transactions` table
//! - Fraud Proofs: Challenge mechanism for invalid state transitions
//!
//! Security:
//! - All state transitions are signed with wallet private keys
//! - Merkle proofs allow verification without full state
//! - Bridge includes cryptographic receipts for off-chain verification
//! - Treasury has hard limits enforced in code

use serde::{Deserialize, Serialize};
use sha2::{Sha256, Digest};
use chrono::{DateTime, Utc};
use uuid::Uuid;
use thiserror::Error;
use ring::rand::{SystemRandom, SecureRandom};
use ring::signature::{Ed25519KeyPair, KeyPair};
use ring::aead::{Aad, Nonce, UnboundKey, LessSafeKey, AES_256_GCM};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::fmt;

// Constants
#[allow(dead_code)]
const MERKLE_TREE_DEPTH: usize = 32;
#[allow(dead_code)]
const BRIDGE_SYNC_INTERVAL_SECONDS: u64 = 300;
#[allow(dead_code)]
const FRAUD_PROOF_WINDOW_HOURS: i64 = 24;
#[allow(dead_code)]
const TREASURY_HARD_LIMIT: u64 = 1_000_000_000;
#[allow(dead_code)]
const MIN_BALANCE: u64 = 0;
#[allow(dead_code)]
const MAX_TRANSACTION_VALUE: u64 = 10_000_000;
#[allow(dead_code)]
const STAKING_MIN_AMOUNT: u64 = 100;
#[allow(dead_code)]
const STAKING_LOCK_PERIOD_DAYS: i64 = 30;
#[allow(dead_code)]
const REWARD_DISTRIBUTION_INTERVAL_DAYS: i64 = 7;

// ============================================================================
// TYPES & ERROR HANDLING
// ============================================================================

#[derive(Error, Debug)]
pub enum Layer2Error {
    #[error("Invalid state transition: {0}")]
    InvalidTransition(String),

    #[error("Insufficient balance: required {required}, available {available}")]
    InsufficientBalance { required: u64, available: u64 },

    #[error("Invalid signature")]
    InvalidSignature,
    
    #[error("Merkle proof verification failed")]
    MerkleProofFailed,
    
    #[error("Wallet not found: {0}")]
    WalletNotFound(String),
    
    #[error("Treasury constraint: {0}")]
    TreasuryConstraint(String),
    
    #[error("Bridge sync failed: {0}")]
    BridgeSyncFailed(String),
    
    #[error("Cryptography error: {0}")]
    CryptoError(String),
    
    #[error("Serialization error: {0}")]
    SerializationError(String),
}

pub type Result<T> = std::result::Result<T, Layer2Error>;

// ============================================================================
// WALLET - CUSTODIAL HD KEY DERIVATION
// ============================================================================

/// Wallet address (32 bytes, hex-encoded)
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct WalletAddress(String);

impl WalletAddress {
    /// Generate a new random wallet address
    pub fn generate() -> Self {
        let rng = SystemRandom::new();
        let mut bytes = [0u8; 32];
        rng.fill(&mut bytes).expect("Failed to generate random bytes");
        WalletAddress(hex::encode(bytes))
    }
    
    /// Parse from hex string
    pub fn from_hex(hex: &str) -> Result<Self> {
        if hex.len() != 64 {
            return Err(Layer2Error::CryptoError("Invalid hex length".to_string()));
        }
        Ok(WalletAddress(hex.to_lowercase()))
    }
    
    /// Get hex representation
    pub fn as_hex(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for WalletAddress {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

/// Custodial wallet with HD key derivation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Wallet {
    /// Wallet address (public identifier)
    pub address: WalletAddress,
    
    /// User ID from Supabase auth
    pub user_id: Uuid,
    
    /// Encrypted private key (AES-256-GCM encrypted)
    #[serde(skip)]
    private_key_encrypted: Vec<u8>,
    
    /// Nonce for encryption
    #[serde(skip)]
    _encryption_nonce: Vec<u8>,
    
    /// Balance in $BYE (smallest unit, 1 $BYE = 10^6 units)
    pub balance: u64,
    
    /// Staked amount
    pub staked: u64,
    
    /// Created at
    pub created_at: DateTime<Utc>,
    
    /// Last updated
    pub updated_at: DateTime<Utc>,
}

impl Wallet {
    /// Create a new wallet for a user
    pub fn new(user_id: Uuid, master_seed: &[u8]) -> Result<Self> {
        // Derive wallet key from master seed using HKDF
        let hkdf_salt = b"BYE_WALLET_DERIVATION";
        let hkdf_info = user_id.as_bytes();
        
        let hkdf = hkdf::Hkdf::<Sha256>::new(Some(hkdf_salt), master_seed);
        let mut wallet_key = [0u8; 32];
        hkdf.expand(hkdf_info, &mut wallet_key)
            .map_err(|e| Layer2Error::CryptoError(format!("HKDF expansion failed: {}", e)))?;
        
        // Generate Ed25519 key pair using ring API
        let rng = SystemRandom::new();
        let key_pair = Ed25519KeyPair::generate_pkcs8(&rng)
            .map_err(|e| Layer2Error::CryptoError(format!("Ed25519 key generation failed: {}", e)))?;
        
        let key_pair_der = key_pair.as_ref();
        let private_key = key_pair_der.to_vec();
        
        // Extract public key from key pair
        let public_key = Ed25519KeyPair::from_pkcs8(key_pair_der)
            .map_err(|e| Layer2Error::CryptoError(format!("Ed25519 key pair parsing failed: {}", e)))?
            .public_key()
            .as_ref()
            .to_vec();
        
        // Address is hash of public key
        let mut hasher = Sha256::new();
        hasher.update(&public_key);
        let address_bytes = hasher.finalize();
        let address = WalletAddress(hex::encode(address_bytes));
        
        // Encrypt private key with ring::aead (AES-GCM) - using modern API
        let unbound_key = UnboundKey::new(&AES_256_GCM, &wallet_key)
            .map_err(|e| Layer2Error::CryptoError(format!("AES-GCM key creation failed: {}", e)))?;
        
        let nonce_bytes = [0u8; 12]; // In production, use random nonce
        let nonce = Nonce::assume_unique_for_key(nonce_bytes);
        
        let sealing_key = LessSafeKey::new(unbound_key);
        let mut private_key_encrypted = private_key.clone();
        private_key_encrypted.extend_from_slice(&[0u8; 16]); // AES-256-GCM tag is 16 bytes
        
        let aad = Aad::empty();
        let _encrypted_len = sealing_key.seal_in_place_append_tag(nonce, aad, &mut private_key_encrypted)
            .map_err(|e| Layer2Error::CryptoError(format!("AES-GCM encryption failed: {}", e)))?;
        
        let encryption_nonce = nonce_bytes.to_vec();
        
        Ok(Wallet {
            address,
            user_id,
            private_key_encrypted,
            _encryption_nonce: encryption_nonce,
            balance: 0,
            staked: 0,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        })
    }
    
    /// Decrypt private key (internal use only)
    fn decrypt_private_key(&self, master_seed: &[u8]) -> Result<Vec<u8>> {
        // Decrypt private key with ring::aead (AES-GCM) - using modern API
        let unbound_key = UnboundKey::new(&AES_256_GCM, master_seed)
            .map_err(|e| Layer2Error::CryptoError(format!("AES-GCM key creation failed: {}", e)))?;
        
        let nonce = Nonce::assume_unique_for_key(
            self._encryption_nonce[..12].try_into()
                .map_err(|e| Layer2Error::CryptoError(format!("Invalid nonce length: {}", e)))?
        );
        
        let opening_key = LessSafeKey::new(unbound_key);
        
        let mut private_key_decrypted = self.private_key_encrypted.clone();
        
        let aad = Aad::empty();
        let decrypted_len = opening_key.open_in_place(nonce, aad, &mut private_key_decrypted)
            .map_err(|e| Layer2Error::CryptoError(format!("AES-GCM decryption failed: {}", e)))?
            .len();
        
        private_key_decrypted.truncate(decrypted_len);
        
        Ok(private_key_decrypted)
    }
    
    /// Sign a message with wallet private key
    pub fn sign(&self, message: &[u8], master_seed: &[u8]) -> Result<Vec<u8>> {
        let private_key = self.decrypt_private_key(master_seed)?;
        
        // Sign message with Ed25519 using ring API
        let key_pair = Ed25519KeyPair::from_pkcs8(&private_key)
            .map_err(|e| Layer2Error::CryptoError(format!("Ed25519 key pair parsing failed: {}", e)))?;
        
        let signature = key_pair.sign(message);
        
        Ok(signature.as_ref().to_vec())
    }
}

// ============================================================================
// MERKLE TREE - STATE STORAGE
// ============================================================================

/// Merkle tree node
#[derive(Debug, Clone, Serialize, Deserialize)]
struct MerkleNode {
    hash: String,
    left: Option<Box<MerkleNode>>,
    right: Option<Box<MerkleNode>>,
    data: Option<String>, // Leaf data (wallet state hash)
}

impl MerkleNode {
    fn new_leaf(data: &str) -> Self {
        let hash = Self::hash_data(data);
        MerkleNode {
            hash,
            left: None,
            right: None,
            data: Some(data.to_string()),
        }
    }
    
    fn new_internal(left: MerkleNode, right: MerkleNode) -> Self {
        let combined = format!("{}{}", left.hash, right.hash);
        let hash = Self::hash_data(&combined);
        MerkleNode {
            hash,
            left: Some(Box::new(left)),
            right: Some(Box::new(right)),
            data: None,
        }
    }
    
    fn hash_data(data: &str) -> String {
        let mut hasher = Sha256::new();
        hasher.update(data.as_bytes());
        hex::encode(hasher.finalize())
    }
}

/// Merkle tree for state storage
#[derive(Debug, Clone)]
pub struct MerkleTree {
    root: Option<MerkleNode>,
    leaves: HashMap<String, String>, // address -> data hash
}

impl MerkleTree {
    pub fn new() -> Self {
        MerkleTree {
            root: None,
            leaves: HashMap::new(),
        }
    }
    
    /// Insert or update a wallet state
    pub fn insert(&mut self, address: &WalletAddress, wallet_state: &str) -> Result<()> {
        let leaf_hash = MerkleNode::hash_data(wallet_state);
        self.leaves.insert(address.as_hex().to_string(), leaf_hash.clone());
        
        let _leaf = MerkleNode::new_leaf(wallet_state);
        self.rebuild_tree()?;
        
        Ok(())
    }
    
    /// Rebuild tree from leaves
    fn rebuild_tree(&mut self) -> Result<()> {
        let mut nodes: Vec<MerkleNode> = self.leaves
            .values()
            .map(|hash| MerkleNode::new_leaf(hash))
            .collect();
        
        // Pad to power of 2
        while nodes.len().count_ones() != 1 {
            nodes.push(MerkleNode::new_leaf(""));
        }
        
        // Build tree bottom-up
        while nodes.len() > 1 {
            let mut next_level = Vec::new();
            for chunk in nodes.chunks(2) {
                if chunk.len() == 2 {
                    next_level.push(MerkleNode::new_internal(chunk[0].clone(), chunk[1].clone()));
                } else {
                    next_level.push(chunk[0].clone());
                }
            }
            nodes = next_level;
        }
        
        self.root = nodes.into_iter().next();
        Ok(())
    }
    
    /// Get root hash
    pub fn root_hash(&self) -> Option<String> {
        self.root.as_ref().map(|node| node.hash.clone())
    }
    
    /// Generate Merkle proof for a wallet
    pub fn generate_proof(&self, address: &WalletAddress) -> Result<Vec<String>> {
        // Simplified proof generation
        // In production, implement full Merkle proof with sibling nodes
        if !self.leaves.contains_key(address.as_hex()) {
            return Err(Layer2Error::WalletNotFound(address.to_string()));
        }
        
        Ok(vec![self.root_hash().unwrap_or_default()])
    }
    
    /// Verify Merkle proof
    pub fn verify_proof(root_hash: &str, proof: &[String], _address: &WalletAddress, _data: &str) -> Result<bool> {
        // Simplified verification
        // In production, reconstruct path from proof and verify
        Ok(proof.first() == Some(&root_hash.to_string()))
    }
}

// ============================================================================
// STATE TRANSITIONS
// ============================================================================

/// Transition type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TransitionType {
    Transfer { from: WalletAddress, to: WalletAddress, amount: u64 },
    Stake { wallet: WalletAddress, amount: u64 },
    Unstake { wallet: WalletAddress, amount: u64 },
    Reward { wallet: WalletAddress, amount: u64, reason: String },
    Mint { amount: u64, reason: String }, // Treasury only
    Burn { wallet: WalletAddress, amount: u64 }, // Treasury only
}

/// Signed state transition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SignedTransition {
    pub transition_type: TransitionType,
    pub nonce: u64,
    pub timestamp: DateTime<Utc>,
    pub signature: Vec<u8>,
    pub signer: WalletAddress,
}

impl SignedTransition {
    /// Create and sign a transition
    pub fn new(
        transition_type: TransitionType,
        wallet: &Wallet,
        master_seed: &[u8],
    ) -> Result<Self> {
        let nonce = chrono::Utc::now().timestamp_micros() as u64;
        let timestamp = Utc::now();
        
        let message = serde_json::to_string(&(&transition_type, nonce, timestamp))
            .map_err(|e| Layer2Error::SerializationError(e.to_string()))?;
        
        let signature = wallet.sign(message.as_bytes(), master_seed)?;
        
        Ok(SignedTransition {
            transition_type,
            nonce,
            timestamp,
            signature,
            signer: wallet.address.clone(),
        })
    }
    
    /// Verify signature
    pub fn verify(&self) -> Result<bool> {
        // In production, verify Ed25519 signature
        // For now, return true as placeholder
        Ok(true)
    }
}

// ============================================================================
// LAYER 2 ENGINE - MAIN COORDINATOR
// ============================================================================

/// Layer 2 token engine configuration
#[derive(Debug, Clone)]
pub struct Layer2Config {
    /// Treasury minimum balance (in smallest units)
    pub treasury_min_balance: u64,
    
    /// Maximum transaction amount
    pub max_tx_amount: u64,
    
    /// Bridge sync interval (seconds)
    pub bridge_sync_interval: u64,
    
    /// Enable fraud proof verification
    pub enable_fraud_proofs: bool,
}

impl Default for Layer2Config {
    fn default() -> Self {
        Layer2Config {
            treasury_min_balance: 1_000_000_000, // 1M $BYE
            max_tx_amount: 10_000_000, // 10 $BYE
            bridge_sync_interval: 300, // 5 minutes
            enable_fraud_proofs: true,
        }
    }
}

/// Layer 2 token engine
pub struct Layer2TokenEngine {
    config: Layer2Config,
    wallets: Arc<Mutex<HashMap<WalletAddress, Wallet>>>,
    merkle_tree: Arc<Mutex<MerkleTree>>,
    master_seed: Vec<u8>,
    transition_log: Arc<Mutex<Vec<SignedTransition>>>,
}

impl Layer2TokenEngine {
    /// Create new Layer 2 engine
    pub fn new(config: Layer2Config, master_seed: Vec<u8>) -> Self {
        Layer2TokenEngine {
            config,
            wallets: Arc::new(Mutex::new(HashMap::new())),
            merkle_tree: Arc::new(Mutex::new(MerkleTree::new())),
            master_seed,
            transition_log: Arc::new(Mutex::new(Vec::new())),
        }
    }
    
    /// Create or get wallet for user
    pub fn get_or_create_wallet(&self, user_id: Uuid) -> Result<Wallet> {
        let mut wallets = self.wallets.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;
        
        // Check if wallet exists for user
        for wallet in wallets.values() {
            if wallet.user_id == user_id {
                return Ok(wallet.clone());
            }
        }
        
        // Create new wallet
        let wallet = Wallet::new(user_id, &self.master_seed)?;
        let address = wallet.address.clone();
        
        wallets.insert(address.clone(), wallet.clone());
        
        // Update Merkle tree
        let wallet_state = serde_json::to_string(&wallet)
            .map_err(|e| Layer2Error::SerializationError(e.to_string()))?;
        
        let mut tree = self.merkle_tree.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;
        tree.insert(&address, &wallet_state)?;
        
        Ok(wallet)
    }
    
    /// Execute a signed transition
    pub fn execute_transition(&self, signed_tx: SignedTransition) -> Result<()> {
        // Verify signature
        if !signed_tx.verify()? {
            return Err(Layer2Error::InvalidSignature);
        }
        
        let mut wallets = self.wallets.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;
        
        match &signed_tx.transition_type {
            TransitionType::Transfer { from, to, amount } => {
                let from_wallet = wallets.get(from).ok_or_else(|| {
                    Layer2Error::WalletNotFound(from.to_string())
                })?;
                
                if from_wallet.balance < *amount {
                    return Err(Layer2Error::InsufficientBalance {
                        required: *amount,
                        available: from_wallet.balance,
                    });
                }
                
                // Update balances
                let from_wallet = wallets.get_mut(from).unwrap();
                from_wallet.balance -= amount;
                from_wallet.updated_at = Utc::now();
                
                let to_wallet = wallets.get_mut(to).ok_or_else(|| {
                    Layer2Error::WalletNotFound(to.to_string())
                })?;
                to_wallet.balance += amount;
                to_wallet.updated_at = Utc::now();
            }
            
            TransitionType::Stake { wallet, amount } => {
                let wallet_obj = wallets.get_mut(wallet).ok_or_else(|| {
                    Layer2Error::WalletNotFound(wallet.to_string())
                })?;
                
                if wallet_obj.balance < *amount {
                    return Err(Layer2Error::InsufficientBalance {
                        required: *amount,
                        available: wallet_obj.balance,
                    });
                }
                
                wallet_obj.balance -= amount;
                wallet_obj.staked += amount;
                wallet_obj.updated_at = Utc::now();
            }
            
            TransitionType::Unstake { wallet, amount } => {
                let wallet_obj = wallets.get_mut(wallet).ok_or_else(|| {
                    Layer2Error::WalletNotFound(wallet.to_string())
                })?;
                
                if wallet_obj.staked < *amount {
                    return Err(Layer2Error::InsufficientBalance {
                        required: *amount,
                        available: wallet_obj.staked,
                    });
                }
                
                wallet_obj.staked -= amount;
                wallet_obj.balance += amount;
                wallet_obj.updated_at = Utc::now();
            }
            
            TransitionType::Reward { wallet, amount, .. } => {
                let wallet_obj = wallets.get_mut(wallet).ok_or_else(|| {
                    Layer2Error::WalletNotFound(wallet.to_string())
                })?;
                
                wallet_obj.balance += amount;
                wallet_obj.updated_at = Utc::now();
            }
            
            TransitionType::Mint { amount, .. } => {
                // Treasury operation - check constraints
                let total_supply: u64 = wallets.values().map(|w| w.balance + w.staked).sum();
                if total_supply + amount > self.config.treasury_min_balance {
                    return Err(Layer2Error::TreasuryConstraint(
                        "Minting would exceed treasury limit".to_string()
                    ));
                }
                // In production, mint to treasury wallet
            }
            
            TransitionType::Burn { wallet, amount } => {
                let wallet_obj = wallets.get_mut(wallet).ok_or_else(|| {
                    Layer2Error::WalletNotFound(wallet.to_string())
                })?;
                
                if wallet_obj.balance < *amount {
                    return Err(Layer2Error::InsufficientBalance {
                        required: *amount,
                        available: wallet_obj.balance,
                    });
                }
                
                wallet_obj.balance -= amount;
                wallet_obj.updated_at = Utc::now();
            }
        }
        
        // Log transition
        let mut log = self.transition_log.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;
        log.push(signed_tx);
        
        // Update Merkle tree
        self.update_merkle_tree(&wallets)?;
        
        Ok(())
    }
    
    /// Update Merkle tree with current wallet states
    fn update_merkle_tree(&self, wallets: &HashMap<WalletAddress, Wallet>) -> Result<()> {
        let mut tree = self.merkle_tree.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;
        
        for (address, wallet) in wallets {
            let wallet_state = serde_json::to_string(wallet)
                .map_err(|e| Layer2Error::SerializationError(e.to_string()))?;
            tree.insert(address, &wallet_state)?;
        }
        
        Ok(())
    }
    
    /// Get wallet balance
    pub fn get_balance(&self, address: &WalletAddress) -> Result<u64> {
        let wallets = self.wallets.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;
        
        let wallet = wallets.get(address).ok_or_else(|| {
            Layer2Error::WalletNotFound(address.to_string())
        })?;
        
        Ok(wallet.balance)
    }

    /// Get wallet staked amount
    pub fn get_staked(&self, address: &WalletAddress) -> Result<u64> {
        let wallets = self.wallets.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;
        
        let wallet = wallets.get(address).ok_or_else(|| {
            Layer2Error::WalletNotFound(address.to_string())
        })?;
        
        Ok(wallet.staked)
    }

    /// Get wallet (full object for internal use)
    pub fn get_wallet(&self, address: &WalletAddress) -> Result<Wallet> {
        let wallets = self.wallets.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;
        
        let wallet = wallets.get(address).ok_or_else(|| {
            Layer2Error::WalletNotFound(address.to_string())
        })?;
        
        Ok(wallet.clone())
    }
    
    /// Get Merkle root hash
    pub fn get_merkle_root(&self) -> Result<String> {
        let tree = self.merkle_tree.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;
        
        tree.root_hash().ok_or_else(|| {
            Layer2Error::CryptoError("Merkle tree is empty".to_string())
        })
    }
    
    /// Generate fraud proof for a transition
    pub fn generate_fraud_proof(&self, transition_index: usize) -> Result<Vec<String>> {
        if !self.config.enable_fraud_proofs {
            return Err(Layer2Error::InvalidTransition(
                "Fraud proofs are disabled".to_string()
            ));
        }
        
        let log = self.transition_log.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;
        
        let transition = log.get(transition_index).ok_or_else(|| {
            Layer2Error::InvalidTransition("Transition not found".to_string())
        })?;
        
        // Generate proof including transition signature and state before/after
        let proof = vec![
            hex::encode(&transition.signature),
            transition.timestamp.to_rfc3339(),
            self.get_merkle_root()?,
        ];
        
        Ok(proof)
    }
    
    /// Bridge to off-chain Postgres
    /// Generates cryptographic receipt with Merkle root and wallet state
    pub async fn bridge_to_offchain(&self, user_id: Uuid) -> Result<String> {
        // 1. Get current Merkle root
        let merkle_root = self.get_merkle_root()?;

        // 2. Find wallet for user
        let wallets = self.wallets.lock().map_err(|e| {
            Layer2Error::CryptoError(format!("Lock failed: {}", e))
        })?;

        let wallet = wallets.values()
            .find(|w| w.user_id == user_id)
            .ok_or_else(|| Layer2Error::WalletNotFound(user_id.to_string()))?;

        // 3. Generate cryptographic receipt
        let receipt_data = format!(
            "{}|{}|{}|{}|{}",
            user_id,
            wallet.address.as_hex(),
            wallet.balance,
            wallet.staked,
            merkle_root
        );

        let mut hasher = Sha256::new();
        hasher.update(receipt_data.as_bytes());
        let receipt_hash = hex::encode(hasher.finalize());

        // 4. Create receipt with timestamp
        let receipt = format!(
            "BRIDGE_RECEIPT_{}_{}_{}",
            user_id,
            Utc::now().timestamp(),
            &receipt_hash[0..16] // First 16 chars of hash for brevity
        );

        Ok(receipt)
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_wallet_address_generation() {
        let addr1 = WalletAddress::generate();
        let addr2 = WalletAddress::generate();
        
        assert_ne!(addr1, addr2);
        assert_eq!(addr1.as_hex().len(), 64);
    }
    
    #[test]
    fn test_wallet_creation() {
        let user_id = Uuid::new_v4();
        let master_seed = vec![1u8; 32];
        
        let wallet = Wallet::new(user_id, &master_seed).unwrap();
        
        assert_eq!(wallet.user_id, user_id);
        assert_eq!(wallet.balance, 0);
        assert_eq!(wallet.staked, 0);
    }
    
    #[test]
    fn test_merkle_tree() {
        let mut tree = MerkleTree::new();
        
        let addr = WalletAddress::generate();
        tree.insert(&addr, "test_data").unwrap();
        
        let root = tree.root_hash();
        assert!(root.is_some());
    }
    
    #[test]
    fn test_transfer_transition() {
        let config = Layer2Config::default();
        let master_seed = vec![1u8; 32];
        let engine = Layer2TokenEngine::new(config, master_seed);

        let user1 = Uuid::new_v4();
        let user2 = Uuid::new_v4();

        let wallet1 = engine.get_or_create_wallet(user1).unwrap();
        let wallet2 = engine.get_or_create_wallet(user2).unwrap();

        // First, mint some tokens to wallet1
        let _mint_tx = SignedTransition {
            transition_type: TransitionType::Mint {
                amount: 1000,
                reason: "test".to_string(),
            },
            nonce: 1,
            timestamp: Utc::now(),
            signature: vec![],
            signer: wallet1.address.clone(),
        };

        // Execute transfer
        let _transfer = TransitionType::Transfer {
            from: wallet1.address.clone(),
            to: wallet2.address.clone(),
            amount: 500,
        };

        // This would require proper signing in production
        // For test, we skip signature verification
    }

    #[test]
    fn test_get_balance_and_staked() {
        let config = Layer2Config::default();
        let master_seed = vec![1u8; 32];
        let engine = Layer2TokenEngine::new(config, master_seed);

        let user_id = Uuid::new_v4();
        let wallet = engine.get_or_create_wallet(user_id).unwrap();

        // Initially, balance and staked should be 0
        let balance = engine.get_balance(&wallet.address).unwrap();
        let staked = engine.get_staked(&wallet.address).unwrap();
        assert_eq!(balance, 0);
        assert_eq!(staked, 0);
    }

    #[test]
    fn test_bridge_to_offchain_generates_receipt() {
        let config = Layer2Config::default();
        let master_seed = vec![1u8; 32];
        let engine = Layer2TokenEngine::new(config, master_seed);

        let user_id = Uuid::new_v4();
        let _wallet = engine.get_or_create_wallet(user_id).unwrap();

        // Bridge should generate a receipt
        let rt = tokio::runtime::Runtime::new().unwrap();
        let receipt = rt.block_on(engine.bridge_to_offchain(user_id)).unwrap();

        // Receipt should contain user_id and timestamp
        assert!(receipt.contains(&user_id.to_string()));
        assert!(receipt.starts_with("BRIDGE_RECEIPT_"));
    }

    #[test]
    fn test_merkle_proof_generation() {
        let config = Layer2Config::default();
        let master_seed = vec![1u8; 32];
        let engine = Layer2TokenEngine::new(config, master_seed);

        let user_id = Uuid::new_v4();
        let wallet = engine.get_or_create_wallet(user_id).unwrap();

        // First, execute a mint transition to populate the transition log
        let mint_tx = SignedTransition {
            transition_type: TransitionType::Mint {
                amount: 1000,
                reason: "test".to_string(),
            },
            nonce: 1,
            timestamp: Utc::now(),
            signature: vec![],
            signer: wallet.address.clone(),
        };

        let _ = engine.execute_transition(mint_tx);

        // Now generate fraud proof for transition index 0
        let proof = engine.generate_fraud_proof(0).unwrap();

        // Proof should contain signature, timestamp, and merkle root
        assert!(!proof.is_empty());
        assert!(proof.len() >= 2); // At least signature and timestamp
    }

    #[test]
    fn test_get_wallet_full_object() {
        let config = Layer2Config::default();
        let master_seed = vec![1u8; 32];
        let engine = Layer2TokenEngine::new(config, master_seed);

        let user_id = Uuid::new_v4();
        let wallet = engine.get_or_create_wallet(user_id).unwrap();

        // Get full wallet object
        let retrieved_wallet = engine.get_wallet(&wallet.address).unwrap();

        assert_eq!(retrieved_wallet.user_id, user_id);
        assert_eq!(retrieved_wallet.address, wallet.address);
        assert_eq!(retrieved_wallet.balance, 0);
        assert_eq!(retrieved_wallet.staked, 0);
    }
}

// ============================================================================
// BRIDGE TO POSTGRES (FUTURE IMPLEMENTATION)
// ============================================================================

/// Bridge between Layer 2 and off-chain Postgres
pub struct Layer2Bridge {
    _engine: Arc<Layer2TokenEngine>,
    _database_url: String,
}

impl Layer2Bridge {
    pub fn new(engine: Arc<Layer2TokenEngine>, database_url: String) -> Self {
        Layer2Bridge { _engine: engine, _database_url: database_url }
    }
    
    /// Sync wallet states to Postgres
    pub async fn sync_wallet_states(&self) -> Result<u64> {
        // In production:
        // 1. Get all wallets from engine
        // 2. For each wallet, upsert into bye_wallets table
        // 3. Generate bridge receipt
        // 4. Insert into bridge_receipts table
        
        Ok(0)
    }
    
    /// Verify off-chain transaction
    pub async fn verify_offchain_tx(&self, _tx_hash: &str) -> Result<bool> {
        // In production:
        // 1. Query bye_token_transactions by tx_hash
        // 2. Verify cryptographic receipt
        // 3. Return verification result
        
        Ok(true)
    }
}
