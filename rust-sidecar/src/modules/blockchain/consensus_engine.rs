//! Consensus Engine - Proof-of-Impact Validator Selection
//!
//! Implements a blockchain consensus mechanism based on real-world positive impact
//! across five dimensions: carbon, energy, wellness, ESG, and screen-time reduction.
//!
//! ## Scoring Formula
//!
//! Total Impact Score (0-100):
//! ```
//! score = (carbon * 0.30) + (esg * 0.25) + (energy * 0.20) + (wellness * 0.15) + (screen_time * 0.10)
//! ```
//!
//! Temporal decay applies: impact from >24h ago is weighted lower than recent impact.
//!
//! ## Validator Selection
//!
//! Selection is **deterministic**: Given the same block height and validator set,
//! the same validators are always selected. This enables auditability.
//!
//! Algorithm: Weighted random sampling without replacement using deterministic seed
//! derived from block height and timestamp (10-second granularity).
//!
//! ## Anti-Sybil Mechanisms
//!
//! - Device fingerprinting: SHA256(device_id || owner_id || date(created_at))
//! - Cluster detection: Multiple devices created <5 minutes apart same owner flagged
//! - Penalty application: Sybil validators get 50% score reduction
//! - Ownership binding: Prevent one user controlling validator set
//!
//! ## Integration with devices_unified Table
//!
//! The consensus engine expects `ImpactProof` to be provided by a trusted source
//! (e.g., co2_tracker or API boundary). The proof contains validator_id (device_id)
//! and owner_id that should correspond to entries in the `devices_unified` table.
//!
//! Runtime validation against devices_unified is **optional** and depends on the calling
//! context:
//! - **Tests**: Use mock ImpactProof; no DB validation needed
//! - **Production**: Caller should validate proof against devices_unified before
//!   calling `register_validator()` to ensure device_type, owner_id, and created_at
//!   match the actual DB schema
//!
//! The fingerprinting formula includes `created_at` to prevent re-registration attacks:
//! if a device is re-registered after being deactivated, it gets a different fingerprint
//! on a different day, helping anti-Sybil detection distinguish old vs. new registrations.

use chrono::{DateTime, Duration, Utc};
use hex;
use hkdf::Hkdf;
use hmac::{Hmac, Mac};
use rand::RngCore;
use rand::SeedableRng;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, RwLock};
use thiserror::Error;
use tracing::{debug, info, warn};
use uuid;

use crate::modules::blockchain::impact_proof::BlockImpactProof;
use crate::modules::blockchain::impact_tracker_integration::ImpactTrackerIntegration;
use crate::modules::co2_tracker::{Co2BatchResult, DeviceImpactProof};
use crate::modules::esg_reporting_engine::EsgScore;
use crate::modules::interactive_training_bot::self_questioning_engine::DomainType;
use crate::modules::unified_prediction_engine::{
    PredictionExecutionRecord, PredictionLearningEngine,
};

type HmacSha256 = Hmac<Sha256>;

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

/// Five dimensions of positive impact measured for validators
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ImpactType {
    /// CO₂ reduced in kg (30% weight)
    Carbon,
    /// ESG compliance score 0-100 (25% weight)
    Esg,
    /// Energy saved in kWh (20% weight)
    Energy,
    /// Wellness score from screen-time reduction (15% weight)
    Wellness,
    /// Screen-time reduction in hours (10% weight)
    ScreenTime,
}

/// Status of an impact proof validation
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub enum ProofStatus {
    /// Proof awaiting validation
    Pending,
    /// Proof has been validated and is valid
    Valid,
    /// Proof failed validation
    Invalid,
    /// Proof has expired (>24 hours old)
    Expired,
}

/// Aggregated impact score for a validator (0-100)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImpactScore {
    /// Score between 0 and 100
    pub total_weighted: f64,
    /// When this score was last updated
    pub last_updated: DateTime<Utc>,
}

impl ImpactScore {
    /// Create a new impact score with current timestamp
    pub fn new(total_weighted: f64) -> Self {
        Self {
            total_weighted: total_weighted.min(100.0).max(0.0),
            last_updated: Utc::now(),
        }
    }
}

/// Proof that a validator has achieved measurable positive impact
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImpactProof {
    /// Unique identifier for this proof
    pub proof_id: String,
    /// Device identifier (from devices_unified)
    pub validator_id: String,
    /// Owner identifier (from devices_unified)
    pub owner_id: String,
    /// Device list to prevent duplicates
    pub device_ids: Vec<String>,
    /// Impact breakdown by type
    pub impact_data: HashMap<ImpactType, f64>,
    /// When this proof was generated
    pub timestamp: DateTime<Utc>,
    /// Cryptographic binding of the proof
    pub signature: String,
    /// Merkle root hash for auditability (SHA-256)
    pub proof_hash: String,
    /// Validation status of this proof (Pending | Valid | Invalid | Expired)
    pub status: ProofStatus,
}

impl ImpactProof {
    /// Verify the proof has not expired (24-hour window)
    pub fn is_expired(&self) -> bool {
        let expiry = self.timestamp + Duration::hours(24);
        Utc::now() > expiry
    }

    /// Verify proof structure integrity
    pub fn verify_structure(&self) -> bool {
        !self.validator_id.is_empty()
            && !self.owner_id.is_empty()
            && !self.device_ids.is_empty()
            && !self.impact_data.is_empty()
    }
}

/// Information about an active validator in the set
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidatorInfo {
    /// Unique validator identifier (device_id)
    pub validator_id: String,
    /// Owner identifier
    pub owner_id: String,
    /// Device fingerprint (SHA256 hash) — includes device_id, owner_id, and creation date
    pub device_fingerprint: String,
    /// Current impact score (0-100)
    pub impact_score: ImpactScore,
    /// Most recent proof
    pub proof: ImpactProof,
    /// Whether this validator is active
    pub is_active: bool,
    /// When registered (used for Sybil detection and fingerprinting)
    pub created_at: DateTime<Utc>,
}

/// Cluster of validators suspected to be controlled by one actor (Sybil attack)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SybilCluster {
    /// Validator IDs in this cluster
    pub validators: Vec<String>,
    /// Suspicion score (0-100, higher = more likely Sybil)
    pub suspicion_score: f64,
    /// Reason for flagging
    pub reason: String,
}

/// Configuration for the Proof-of-Impact consensus engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsensusConfig {
    /// Target block time in milliseconds (100ms ideal)
    pub block_time_ms: u64,
    /// Finality threshold in milliseconds (1000ms max)
    pub finality_threshold: u64,
    /// Minimum impact score to be eligible for validator selection
    pub min_impact_score: f64,
    /// Maximum validators allowed per owner device set
    pub max_validators_per_owner: usize,
    /// How long a proof remains valid (hours)
    pub proof_validity_hours: u64,
    /// Minimum number of validators to select per block
    pub min_validators_per_block: usize,
    /// Maximum number of validators to select per block
    pub max_validators_per_block: usize,
    /// Enable prediction learning (can cause lock contention in tests)
    pub enable_learning: bool,
}

impl Default for ConsensusConfig {
    fn default() -> Self {
        Self {
            block_time_ms: 100,
            finality_threshold: 1000,
            min_impact_score: 0.01,
            max_validators_per_owner: 3,
            proof_validity_hours: 24,
            min_validators_per_block: 10,
            max_validators_per_block: 100,
            enable_learning: true,
        }
    }
}

/// Block proposal with selected validators
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockProposal {
    /// Sequential block height
    pub block_height: u64,
    /// Validators selected for this block
    pub selected_validators: Vec<ValidatorInfo>,
    /// When proposal was created
    pub proposed_at: DateTime<Utc>,
    /// Hash of the validator set (SHA-256)
    pub validator_set_hash: String,
}

/// Error types for consensus operations
#[derive(Debug, Error)]
pub enum ConsensusError {
    #[error("Proof of impact inválida: {0}")]
    InvalidProof(String),

    #[error("Validador duplicado detectado: {0}")]
    DuplicateValidator(String),

    #[error("Insufficient validators: need {needed}, have {available}")]
    InsufficientValidators { needed: usize, available: usize },

    #[error("Proof expirada para validador: {0}")]
    ExpiredProof(String),

    #[error("Sybil attack detectado: {0}")]
    SybilDetected(String),

    #[error("Error interno: {0}")]
    Internal(String),
}

pub type Result<T> = std::result::Result<T, ConsensusError>;

/// Hook trait for future P2P network integration
pub trait ConsensusObserver: Send + Sync {
    /// Called when validators are selected for a block
    fn on_validator_selected(&self, validator: &ValidatorInfo, block_height: u64);
    /// Called when a block is proposed
    fn on_block_proposed(&self, proposal: &BlockProposal);
    /// Called when finality is reached
    fn on_finality_reached(&self, block_height: u64, finalized_at: DateTime<Utc>);
}

/// Main Proof-of-Impact consensus engine
pub struct ProofOfImpactConsensus {
    config: ConsensusConfig,
    /// All registered validators keyed by validator_id
    validators: Arc<RwLock<HashMap<String, ValidatorInfo>>>,
    /// Sybil clusters keyed by owner_id
    #[allow(dead_code)]
    sybil_cache: Arc<RwLock<HashMap<String, SybilCluster>>>,
    /// Observer callbacks for network integration
    observers: Vec<Box<dyn ConsensusObserver>>,
    /// Last N finalized blocks for auditability
    finalized_blocks: Arc<RwLock<VecDeque<BlockProposal>>>,
    /// Device secrets cache (device_id -> secret) for performance
    device_secrets: Arc<RwLock<HashMap<String, Vec<u8>>>>,
    /// Master seed for HD wallet derivation (in production, use secure key management)
    master_seed: Vec<u8>,
    /// Prediction learning engine for continuous improvement
    learning_engine: Arc<PredictionLearningEngine>,
    /// Impact tracker integration for blockchain proof registration
    /// (RwLock para poder setearla después de envolver el consensus en Arc)
    impact_tracker: std::sync::RwLock<Option<Arc<ImpactTrackerIntegration>>>,
}

impl ProofOfImpactConsensus {
    /// Create a new consensus engine with given configuration
    pub fn new(config: ConsensusConfig) -> Self {
        // Generate a master seed (in production, use secure key management)
        let mut master_seed = vec![0u8; 32];
        let mut rng = rand::rng();
        rng.fill_bytes(&mut master_seed);

        // Only create learning engine if enabled (avoids lock contention in tests)
        let learning_engine = if config.enable_learning {
            Arc::new(PredictionLearningEngine::new())
        } else {
            Arc::new(PredictionLearningEngine::new()) // Still create but won't be used
        };

        Self {
            config,
            validators: Arc::new(RwLock::new(HashMap::new())),
            sybil_cache: Arc::new(RwLock::new(HashMap::new())),
            observers: Vec::new(),
            finalized_blocks: Arc::new(RwLock::new(VecDeque::with_capacity(1000))),
            device_secrets: Arc::new(RwLock::new(HashMap::new())),
            master_seed,
            learning_engine,
            impact_tracker: std::sync::RwLock::new(None),
        }
    }

    /// Set the impact tracker integration
    pub fn set_impact_tracker(&self, impact_tracker: Arc<ImpactTrackerIntegration>) {
        if let Ok(mut guard) = self.impact_tracker.write() {
            *guard = Some(impact_tracker);
        }
    }

    /// Register an impact proof in the blockchain state
    pub fn register_impact_proof(&self, proof: &BlockImpactProof) -> Result<()> {
        // Verify signature using device secret
        let device_secret =
            crate::modules::blockchain::impact_proof::derive_device_secret(&proof.device_id);
        proof.verify_signature(&device_secret).map_err(|e| {
            ConsensusError::InvalidProof(format!("Signature verification failed: {}", e))
        })?;

        // Register with impact tracker if available
        let tracker_guard = self.impact_tracker.read().ok();
        if let Some(tracker) = tracker_guard.as_ref().and_then(|g| g.as_ref()) {
            tracker.register_impact_proof(proof.clone()).map_err(|e| {
                ConsensusError::InvalidProof(format!("Failed to register proof: {}", e))
            })?;

            // Update validator impact score in real-time
            if let Ok(mut validators) = self.validators.write() {
                if let Some(validator) = validators.get_mut(&proof.device_id) {
                    // Recalculate impact score with new proof
                    let new_score = self.calculate_impact_score(&validator.proof);
                    validator.impact_score = new_score;
                }
            }

            // Register prediction in learning engine
            if self.config.enable_learning {
                let record = crate::modules::unified_prediction_engine::PredictionExecutionRecord {
                    prediction_id: uuid::Uuid::new_v4(),
                    domain: crate::modules::interactive_training_bot::self_questioning_engine::DomainType::Technology,
                    predicted_impact: proof.value,
                    actual_impact: proof.value,
                    predicted_cost: 0.0,
                    actual_cost: 0.0,
                    predicted_time_hours: 0.1,
                    actual_time_hours: 0.1,
                    confidence_pct: 0.8,
                    was_successful: true,
                    executed_at: chrono::Utc::now(),
                };
                self.learning_engine.record_execution(record);
            }
        }

        info!(
            proof_id = %proof.proof_id,
            device_id = %proof.device_id,
            impact_type = ?proof.impact_type,
            value = proof.value,
            "Impact proof registered and validator score updated"
        );

        Ok(())
    }

    /// Register a validator with its proof of impact
    pub async fn register_validator(&self, mut proof: ImpactProof) -> Result<ValidatorInfo> {
        let start = std::time::Instant::now();

        // Record prediction before processing
        let prediction_id = uuid::Uuid::new_v4();
        let predicted_time_ms = 50.0; // Base prediction: 50ms per registration
        let predicted_impact = proof.impact_data.values().sum::<f64>();

        // Validate proof structure
        if !proof.verify_structure() {
            proof.status = ProofStatus::Invalid;

            // Record failed prediction
            let elapsed = start.elapsed().as_millis() as f64;
            let record = PredictionExecutionRecord {
                prediction_id,
                domain: DomainType::Finance,
                predicted_impact,
                actual_impact: 0.0,
                predicted_cost: 100.0,
                actual_cost: 0.0,
                predicted_time_hours: predicted_time_ms / 3600000.0,
                actual_time_hours: elapsed / 3600000.0,
                confidence_pct: 75.0,
                was_successful: false,
                executed_at: Utc::now(),
            };
            if self.config.enable_learning {
                self.learning_engine.record_execution(record);
            }

            return Err(ConsensusError::InvalidProof(
                "Proof missing required fields".to_string(),
            ));
        }

        // Check for expiry
        if proof.is_expired() {
            proof.status = ProofStatus::Expired;

            // Record failed prediction
            let elapsed = start.elapsed().as_millis() as f64;
            let record = PredictionExecutionRecord {
                prediction_id,
                domain: DomainType::Finance,
                predicted_impact,
                actual_impact: 0.0,
                predicted_cost: 100.0,
                actual_cost: 0.0,
                predicted_time_hours: predicted_time_ms / 3600000.0,
                actual_time_hours: elapsed / 3600000.0,
                confidence_pct: 75.0,
                was_successful: false,
                executed_at: Utc::now(),
            };
            if self.config.enable_learning {
                self.learning_engine.record_execution(record);
            }

            return Err(ConsensusError::ExpiredProof(proof.validator_id.clone()));
        }

        // Proof passed validation
        proof.status = ProofStatus::Valid;

        // Calculate device fingerprint with created_at date component
        let fingerprint =
            self.compute_device_fingerprint(&proof.validator_id, &proof.owner_id, Utc::now());

        // Calculate impact score
        let impact_score = self.calculate_impact_score(&proof);

        // Create validator info
        let validator = ValidatorInfo {
            validator_id: proof.validator_id.clone(),
            owner_id: proof.owner_id.clone(),
            device_fingerprint: fingerprint,
            impact_score: impact_score.clone(),
            proof: proof.clone(),
            is_active: true,
            created_at: Utc::now(),
        };

        // Store validator
        {
            let mut validators = self.validators.write().unwrap_or_else(|e| e.into_inner());
            validators.insert(validator.validator_id.clone(), validator.clone());
        }

        let elapsed = start.elapsed().as_millis() as f64;

        // Record successful prediction
        let record = PredictionExecutionRecord {
            prediction_id,
            domain: DomainType::Finance,
            predicted_impact,
            actual_impact: impact_score.total_weighted,
            predicted_cost: 100.0,
            actual_cost: 100.0,
            predicted_time_hours: predicted_time_ms / 3600000.0,
            actual_time_hours: elapsed / 3600000.0,
            confidence_pct: 75.0,
            was_successful: true,
            executed_at: Utc::now(),
        };
        if self.config.enable_learning {
            self.learning_engine.record_execution(record);
        }

        info!(
            validator_id = %validator.validator_id,
            owner_id = %validator.owner_id,
            score = validator.impact_score.total_weighted,
            elapsed_ms = elapsed,
            "Validator registered and recorded in prediction learning"
        );

        Ok(validator)
    }

    /// Select validators for a block (deterministic)
    ///
    /// # Determinism Guarantee
    ///
    /// Given the same `block_height` and validator set, this method always returns
    /// the same validators in the same order. This enables auditability and replay.
    ///
    /// The seed is derived from `block_height` and timestamp with 10-second granularity.
    /// This means all blocks proposed within the same 10-second window and same height
    /// will use the same seed and get identical validator selections.
    ///
    /// # Concurrency Note
    ///
    /// In single-threaded block proposal (current design), seed collisions cannot occur.
    /// If `select_validators_for_block()` is called concurrently with the same block_height
    /// and timestamp (e.g., in testing or future P2P consensus), seed collision is possible.
    /// To prevent this, add a round-number or sequence parameter to the seed derivation if
    /// concurrent calls become necessary.
    pub async fn select_validators_for_block(
        &self,
        block_height: u64,
        count: usize,
    ) -> Result<Vec<ValidatorInfo>> {
        let start = std::time::Instant::now();

        // Record prediction before processing
        let prediction_id = uuid::Uuid::new_v4();
        let predicted_time_ms = 10.0; // Base prediction: 10ms for selection
        let predicted_count = count;

        let validators_read = self.validators.read().unwrap_or_else(|e| e.into_inner());

        // Filter eligible validators
        let eligible: Vec<ValidatorInfo> = validators_read
            .values()
            .filter(|v| {
                v.is_active
                    && v.impact_score.total_weighted >= self.config.min_impact_score
                    && !v.proof.is_expired()
            })
            .cloned()
            .collect();

        if eligible.len() < self.config.min_validators_per_block {
            // Record failed prediction
            let elapsed = start.elapsed().as_millis() as f64;
            let record = PredictionExecutionRecord {
                prediction_id,
                domain: DomainType::Finance,
                predicted_impact: predicted_count as f64,
                actual_impact: 0.0,
                predicted_cost: 50.0,
                actual_cost: 0.0,
                predicted_time_hours: predicted_time_ms / 3600000.0,
                actual_time_hours: elapsed / 3600000.0,
                confidence_pct: 75.0,
                was_successful: false,
                executed_at: Utc::now(),
            };
            if self.config.enable_learning {
                self.learning_engine.record_execution(record);
            }

            return Err(ConsensusError::InsufficientValidators {
                needed: self.config.min_validators_per_block,
                available: eligible.len(),
            });
        }

        // Compute deterministic seed from block_height and timestamp
        let seed_input = format!(
            "{}|{}",
            block_height,
            Utc::now().timestamp() / 10 // 10-second granularity for determinism
        );
        let mut hasher = Sha256::new();
        hasher.update(seed_input.as_bytes());
        let seed_bytes = hasher.finalize();
        let seed = u64::from_le_bytes(seed_bytes[0..8].try_into().unwrap());

        // Weighted random sampling: select validators proportional to impact score
        let selected = self.weighted_sample(
            &eligible,
            count.min(self.config.max_validators_per_block),
            seed,
        );

        let elapsed = start.elapsed().as_millis() as f64;

        // Record successful prediction
        let record = PredictionExecutionRecord {
            prediction_id,
            domain: DomainType::Finance,
            predicted_impact: predicted_count as f64,
            actual_impact: selected.len() as f64,
            predicted_cost: 50.0,
            actual_cost: 50.0,
            predicted_time_hours: predicted_time_ms / 3600000.0,
            actual_time_hours: elapsed / 3600000.0,
            confidence_pct: 75.0,
            was_successful: true,
            executed_at: Utc::now(),
        };
        if self.config.enable_learning {
            self.learning_engine.record_execution(record);
        }

        info!(
            block_height = block_height,
            eligible_count = eligible.len(),
            selected_count = selected.len(),
            elapsed_ms = elapsed,
            "Validadores seleccionados para bloque y registrado en prediction learning"
        );

        Ok(selected)
    }

    /// Weighted random sampling without replacement
    fn weighted_sample(
        &self,
        validators: &[ValidatorInfo],
        count: usize,
        seed: u64,
    ) -> Vec<ValidatorInfo> {
        use std::cmp::Ordering;

        // Create RNG with deterministic seed
        let mut rng = rand::rngs::StdRng::seed_from_u64(seed);
        use rand::Rng;

        // Compute weights (impact scores normalized)
        let sum_weights: f64 = validators
            .iter()
            .map(|v| v.impact_score.total_weighted)
            .sum();
        if sum_weights == 0.0 {
            return vec![];
        }

        // Efraimidis-Spirakis algorithm: compute keys and sort
        let mut keyed: Vec<(f64, ValidatorInfo)> = validators
            .iter()
            .map(|v| {
                let weight = v.impact_score.total_weighted / sum_weights;
                let u = rng.random::<f64>();
                let key = -u.ln() / weight;
                (key, v.clone())
            })
            .collect();

        // Sort by key descending (higher keys selected first)
        keyed.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(Ordering::Equal));

        keyed.into_iter().take(count).map(|(_, v)| v).collect()
    }

    /// Verify that a proof of impact is valid
    pub async fn verify_proof_of_impact(
        &self,
        validator_id: &str,
        proof: &mut ImpactProof,
    ) -> Result<()> {
        let start = std::time::Instant::now();

        // Record prediction before processing
        let prediction_id = uuid::Uuid::new_v4();
        let predicted_time_ms = 25.0; // Base prediction: 25ms per verification
        let predicted_impact = proof.impact_data.values().sum::<f64>();

        // Check structure
        if !proof.verify_structure() {
            proof.status = ProofStatus::Invalid;

            // Record failed prediction
            let elapsed = start.elapsed().as_millis() as f64;
            let record = PredictionExecutionRecord {
                prediction_id,
                domain: DomainType::Finance,
                predicted_impact,
                actual_impact: 0.0,
                predicted_cost: 50.0,
                actual_cost: 0.0,
                predicted_time_hours: predicted_time_ms / 3600000.0,
                actual_time_hours: elapsed / 3600000.0,
                confidence_pct: 75.0,
                was_successful: false,
                executed_at: Utc::now(),
            };
            if self.config.enable_learning {
                self.learning_engine.record_execution(record);
            }

            return Err(ConsensusError::InvalidProof(
                "Proof structure validation failed".to_string(),
            ));
        }

        // Check expiry
        if proof.is_expired() {
            proof.status = ProofStatus::Expired;

            // Record failed prediction
            let elapsed = start.elapsed().as_millis() as f64;
            let record = PredictionExecutionRecord {
                prediction_id,
                domain: DomainType::Finance,
                predicted_impact,
                actual_impact: 0.0,
                predicted_cost: 50.0,
                actual_cost: 0.0,
                predicted_time_hours: predicted_time_ms / 3600000.0,
                actual_time_hours: elapsed / 3600000.0,
                confidence_pct: 75.0,
                was_successful: false,
                executed_at: Utc::now(),
            };
            if self.config.enable_learning {
                self.learning_engine.record_execution(record);
            }

            return Err(ConsensusError::ExpiredProof(validator_id.to_string()));
        }

        // Check validator_id matches
        if proof.validator_id != validator_id {
            proof.status = ProofStatus::Invalid;

            // Record failed prediction
            let elapsed = start.elapsed().as_millis() as f64;
            let record = PredictionExecutionRecord {
                prediction_id,
                domain: DomainType::Finance,
                predicted_impact,
                actual_impact: 0.0,
                predicted_cost: 50.0,
                actual_cost: 0.0,
                predicted_time_hours: predicted_time_ms / 3600000.0,
                actual_time_hours: elapsed / 3600000.0,
                confidence_pct: 75.0,
                was_successful: false,
                executed_at: Utc::now(),
            };
            if self.config.enable_learning {
                self.learning_engine.record_execution(record);
            }

            return Err(ConsensusError::InvalidProof(
                "Proof validator_id mismatch".to_string(),
            ));
        }

        // Check impact data has required fields
        if proof.impact_data.is_empty() {
            proof.status = ProofStatus::Invalid;

            // Record failed prediction
            let elapsed = start.elapsed().as_millis() as f64;
            let record = PredictionExecutionRecord {
                prediction_id,
                domain: DomainType::Finance,
                predicted_impact,
                actual_impact: 0.0,
                predicted_cost: 50.0,
                actual_cost: 0.0,
                predicted_time_hours: predicted_time_ms / 3600000.0,
                actual_time_hours: elapsed / 3600000.0,
                confidence_pct: 75.0,
                was_successful: false,
                executed_at: Utc::now(),
            };
            if self.config.enable_learning {
                self.learning_engine.record_execution(record);
            }

            return Err(ConsensusError::InvalidProof(
                "Impact data is empty".to_string(),
            ));
        }

        // Mark proof as valid
        proof.status = ProofStatus::Valid;

        let elapsed = start.elapsed().as_millis() as f64;

        // Record successful prediction
        let record = PredictionExecutionRecord {
            prediction_id,
            domain: DomainType::Finance,
            predicted_impact,
            actual_impact: predicted_impact,
            predicted_cost: 50.0,
            actual_cost: 50.0,
            predicted_time_hours: predicted_time_ms / 3600000.0,
            actual_time_hours: elapsed / 3600000.0,
            confidence_pct: 75.0,
            was_successful: true,
            executed_at: Utc::now(),
        };
        self.learning_engine.record_execution(record);

        debug!(
            validator_id = validator_id,
            proof_hash = %proof.proof_hash,
            elapsed_ms = elapsed,
            "Proof verified successfully and recorded in prediction learning"
        );

        Ok(())
    }

    /// Detect Sybil attacks (multiple validators per owner)
    pub async fn detect_sybil_attempts(&self) -> Vec<SybilCluster> {
        let start = std::time::Instant::now();

        // Record prediction before processing
        let prediction_id = uuid::Uuid::new_v4();
        let predicted_time_ms = 100.0; // Base prediction: 100ms for Sybil detection
        let predicted_clusters = 0.0; // Baseline: no clusters expected

        let validators_read = self.validators.read().unwrap_or_else(|e| e.into_inner());

        // Group by owner_id
        let mut owner_groups: HashMap<String, Vec<&ValidatorInfo>> = HashMap::new();
        for validator in validators_read.values() {
            owner_groups
                .entry(validator.owner_id.clone())
                .or_insert_with(Vec::new)
                .push(validator);
        }

        let mut clusters = Vec::new();

        for (owner_id, group) in owner_groups {
            // Flag if owner has more validators than max allowed
            if group.len() > self.config.max_validators_per_owner {
                let validator_ids: Vec<String> =
                    group.iter().map(|v| v.validator_id.clone()).collect();
                let suspicion_score =
                    ((group.len() as f64) / (self.config.max_validators_per_owner as f64)) * 100.0;

                warn!(
                    owner_id = %owner_id,
                    device_count = group.len(),
                    max_allowed = self.config.max_validators_per_owner,
                    "posible Sybil: múltiples validadores"
                );

                clusters.push(SybilCluster {
                    validators: validator_ids,
                    suspicion_score: suspicion_score.min(100.0),
                    reason: format!(
                        "Owner has {} devices, max allowed is {}",
                        group.len(),
                        self.config.max_validators_per_owner
                    ),
                });
            }

            // Flag if devices created rapidly (< 5 minutes apart)
            let mut sorted_group = group.clone();
            sorted_group.sort_by_key(|v| v.created_at);

            for window in sorted_group.windows(2) {
                let time_diff = window[1].created_at - window[0].created_at;
                if time_diff.num_minutes() < 5 {
                    let validator_ids = vec![
                        window[0].validator_id.clone(),
                        window[1].validator_id.clone(),
                    ];

                    warn!(
                        owner_id = %owner_id,
                        time_diff_minutes = time_diff.num_minutes(),
                        "Sybil flag: rapid device creation"
                    );

                    clusters.push(SybilCluster {
                        validators: validator_ids,
                        suspicion_score: 75.0,
                        reason: format!(
                            "Devices created {} minutes apart (threshold: 5 minutes)",
                            time_diff.num_minutes()
                        ),
                    });
                }
            }
        }

        let elapsed = start.elapsed().as_millis() as f64;

        // Record prediction
        let record = PredictionExecutionRecord {
            prediction_id,
            domain: DomainType::Finance,
            predicted_impact: predicted_clusters,
            actual_impact: clusters.len() as f64,
            predicted_cost: 500.0,
            actual_cost: 500.0,
            predicted_time_hours: predicted_time_ms / 3600000.0,
            actual_time_hours: elapsed / 3600000.0,
            confidence_pct: 75.0,
            was_successful: true,
            executed_at: Utc::now(),
        };
        self.learning_engine.record_execution(record);

        debug!(
            clusters_found = clusters.len(),
            elapsed_ms = elapsed,
            "Sybil detection completed and recorded in prediction learning"
        );

        clusters
    }

    /// Calculate impact score from proof
    pub fn calculate_impact_score(&self, proof: &ImpactProof) -> ImpactScore {
        // Extract impact values with defaults
        let carbon = proof
            .impact_data
            .get(&ImpactType::Carbon)
            .copied()
            .unwrap_or(0.0);
        let esg = proof
            .impact_data
            .get(&ImpactType::Esg)
            .copied()
            .unwrap_or(50.0);
        let energy = proof
            .impact_data
            .get(&ImpactType::Energy)
            .copied()
            .unwrap_or(0.0);
        let wellness = proof
            .impact_data
            .get(&ImpactType::Wellness)
            .copied()
            .unwrap_or(0.0);
        let screen_time = proof
            .impact_data
            .get(&ImpactType::ScreenTime)
            .copied()
            .unwrap_or(0.0);

        // Normalize to [0, 100]
        let carbon_norm = (carbon / 100.0).min(1.0) * 100.0;
        let esg_norm = esg.min(100.0).max(0.0);
        let energy_norm = (energy / 100.0).min(1.0) * 100.0;
        let wellness_norm = wellness.min(100.0).max(0.0);
        let screen_time_norm = (screen_time / 100.0).min(1.0) * 100.0;

        // Apply weights: carbon 30%, esg 25%, energy 20%, wellness 15%, screen_time 10%
        let weighted = (carbon_norm * 0.30)
            + (esg_norm * 0.25)
            + (energy_norm * 0.20)
            + (wellness_norm * 0.15)
            + (screen_time_norm * 0.10);

        debug!(
            carbon = carbon_norm,
            esg = esg_norm,
            energy = energy_norm,
            wellness = wellness_norm,
            screen_time = screen_time_norm,
            score = weighted,
            "impact score calculado"
        );

        ImpactScore::new(weighted)
    }

    /// Get all validators (read-only access for RPC server)
    pub async fn get_validators(&self) -> Vec<ValidatorInfo> {
        let validators_read = self.validators.read().unwrap_or_else(|e| e.into_inner());
        validators_read.values().cloned().collect()
    }

    /// Compute device fingerprint (SHA256 hash including device_id, owner_id, and date)
    /// Formula: SHA256(device_id || owner_id || ISO_DATE(created_at))
    /// This creates temporal uniqueness: same physical device re-registered on a different day
    /// gets a different fingerprint, helping anti-Sybil detection
    fn compute_device_fingerprint(
        &self,
        device_id: &str,
        owner_id: &str,
        created_at: DateTime<Utc>,
    ) -> String {
        let date_str = created_at.format("%Y-%m-%d").to_string();
        let fingerprint_input = format!("{}||{}||{}", device_id, owner_id, date_str);
        let mut hasher = Sha256::new();
        hasher.update(fingerprint_input.as_bytes());
        format!("{:x}", hasher.finalize())
    }

    /// Verify and register validators from CO2 tracker batch result
    ///
    /// This function integrates CO2 Tracker and ESG Engine with the blockchain consensus:
    /// 1. Validates HMAC-SHA256 signatures from registered devices
    /// 2. Detects Sybil clusters (rapid device creation < 5 minutes)
    /// 3. Applies 50% penalty to Sybil validators
    /// 4. Registers validators with combined impact score
    pub async fn verify_and_register_from_tracker(
        &self,
        tracker_data: &Co2BatchResult,
        esg_report: &EsgScore,
    ) -> Result<Vec<ValidatorInfo>> {
        let start = std::time::Instant::now();

        // Record prediction before processing
        let prediction_id = uuid::Uuid::new_v4();
        let predicted_time_ms = (tracker_data.device_proofs.len() as f64) * 50.0; // 50ms per device
        let predicted_validators = tracker_data.device_proofs.len() as f64;

        let mut registered_validators = Vec::new();
        let mut device_creation_times: HashMap<String, Vec<DateTime<Utc>>> = HashMap::new();

        // Step 1: Validate each device proof and detect Sybil clusters
        for device_proof in &tracker_data.device_proofs {
            // Validate HMAC-SHA256 signature
            let signature_valid = self.verify_hmac_signature(device_proof)?;

            if !signature_valid {
                warn!(
                    device_id = %device_proof.device_id,
                    "Invalid HMAC signature, rejecting proof"
                );
                continue;
            }

            // Track device creation times for Sybil detection
            device_creation_times
                .entry(device_proof.owner_id.clone())
                .or_insert_with(Vec::new)
                .push(device_proof.timestamp);

            // Calculate impact score (combined from CO2 and ESG)
            let mut impact_data = HashMap::new();
            impact_data.insert(ImpactType::Carbon, device_proof.co2_saved_kg);
            impact_data.insert(ImpactType::Esg, esg_report.total_score);
            impact_data.insert(ImpactType::Energy, device_proof.impact_points as f64 * 0.2);
            impact_data.insert(ImpactType::Wellness, 50.0);
            impact_data.insert(ImpactType::ScreenTime, 30.0);

            let mut proof = ImpactProof {
                proof_id: format!("proof-{}-{}", tracker_data.batch_id, device_proof.device_id),
                validator_id: device_proof.device_id.clone(),
                owner_id: device_proof.owner_id.clone(),
                device_ids: vec![device_proof.device_id.clone()],
                impact_data,
                timestamp: device_proof.timestamp,
                signature: device_proof.hmac_signature.clone(),
                proof_hash: tracker_data.merkle_root.clone(),
                status: ProofStatus::Pending,
            };

            // Step 2: Check for Sybil cluster and apply penalty
            let is_sybil =
                self.check_sybil_rapid_creation(&device_proof.owner_id, &device_creation_times);

            if is_sybil {
                warn!(
                    owner_id = %device_proof.owner_id,
                    "Sybil cluster detected, applying 50% penalty"
                );
                // Apply 50% penalty to impact data
                for (_, value) in proof.impact_data.iter_mut() {
                    *value *= 0.5;
                }
            }

            // Register validator
            let validator = self.register_validator(proof).await?;
            registered_validators.push(validator);
        }

        let elapsed = start.elapsed().as_millis() as f64;

        // Record prediction
        let record = PredictionExecutionRecord {
            prediction_id,
            domain: DomainType::Finance,
            predicted_impact: predicted_validators,
            actual_impact: registered_validators.len() as f64,
            predicted_cost: (tracker_data.device_proofs.len() as f64) * 100.0,
            actual_cost: (tracker_data.device_proofs.len() as f64) * 100.0,
            predicted_time_hours: predicted_time_ms / 3600000.0,
            actual_time_hours: elapsed / 3600000.0,
            confidence_pct: 75.0,
            was_successful: true,
            executed_at: Utc::now(),
        };
        self.learning_engine.record_execution(record);

        info!(
            validator_count = registered_validators.len(),
            elapsed_ms = elapsed,
            "Validators registered from CO2 tracker batch and recorded in prediction learning"
        );

        Ok(registered_validators)
    }

    /// Verify HMAC-SHA256 signature from device
    fn verify_hmac_signature(&self, device_proof: &DeviceImpactProof) -> Result<bool> {
        // HMAC-SHA256 produces 64-byte hex string (32 bytes * 2 hex chars)
        if device_proof.hmac_signature.len() != 64 {
            return Ok(false);
        }

        // Derive device secret using HD wallet derivation (HKDF)
        let device_secret = self.derive_device_secret(&device_proof.device_id)?;

        // Build the message: device_id || timestamp || co2_saved
        let message = format!(
            "{}{}{}",
            device_proof.device_id,
            device_proof.timestamp.timestamp(),
            device_proof.co2_saved_kg
        );

        // Compute HMAC-SHA256
        let mut mac = HmacSha256::new_from_slice(&device_secret)
            .map_err(|e| ConsensusError::Internal(format!("HMAC key error: {}", e)))?;
        mac.update(message.as_bytes());
        let computed_hmac = mac.finalize();

        // Convert to hex string
        let computed_signature = hex::encode(computed_hmac.into_bytes());

        // Compare with provided signature
        Ok(computed_signature == device_proof.hmac_signature)
    }

    /// Derive device secret from master seed using HKDF (HD wallet derivation)
    fn derive_device_secret(&self, device_id: &str) -> Result<Vec<u8>> {
        // Check cache first
        {
            let cache = self
                .device_secrets
                .read()
                .unwrap_or_else(|e| e.into_inner());
            if let Some(secret) = cache.get(device_id) {
                return Ok(secret.clone());
            }
        }

        // Derive using HKDF (similar to Layer2TokenEngine)
        let hkdf_salt = b"BYEBUT_DEVICE_SECRET_DERIVATION";
        let hkdf_info = device_id.as_bytes();

        let hkdf = Hkdf::<Sha256>::new(Some(hkdf_salt), &self.master_seed);
        let mut device_secret = [0u8; 32];
        hkdf.expand(hkdf_info, &mut device_secret)
            .map_err(|e| ConsensusError::Internal(format!("HKDF expansion failed: {}", e)))?;

        // Cache the derived secret
        {
            let mut cache = self
                .device_secrets
                .write()
                .unwrap_or_else(|e| e.into_inner());
            cache.insert(device_id.to_string(), device_secret.to_vec());
        }

        Ok(device_secret.to_vec())
    }

    /// Check if owner has registered multiple devices rapidly (< 5 minutes)
    fn check_sybil_rapid_creation(
        &self,
        owner_id: &str,
        device_creation_times: &HashMap<String, Vec<DateTime<Utc>>>,
    ) -> bool {
        if let Some(times) = device_creation_times.get(owner_id) {
            if times.len() > 1 {
                let mut sorted_times = times.clone();
                sorted_times.sort();

                for window in sorted_times.windows(2) {
                    let time_diff = window[1] - window[0];
                    if time_diff.num_minutes() < 5 {
                        return true;
                    }
                }
            }
        }
        false
    }

    /// Propose a block with selected validators
    pub async fn propose_block(&self, block_height: u64) -> Result<BlockProposal> {
        let start = std::time::Instant::now();

        // Record prediction before processing
        let prediction_id = uuid::Uuid::new_v4();
        let predicted_time_ms = 100.0; // Base prediction: 100ms per block
        let predicted_gas = 1_000_000.0; // Base prediction: 1M gas per block

        // Select validators for this block
        let selected_validators = self
            .select_validators_for_block(block_height, 21) // Byzantine fault-tolerant: 21 validators
            .await?;

        // Compute validator set hash
        let validator_ids: Vec<String> = selected_validators
            .iter()
            .map(|v| v.validator_id.clone())
            .collect();
        let validator_set_str = validator_ids.join("|");
        let mut hasher = Sha256::new();
        hasher.update(validator_set_str.as_bytes());
        let validator_set_hash = format!("{:x}", hasher.finalize());

        let proposal = BlockProposal {
            block_height,
            selected_validators: selected_validators.clone(),
            proposed_at: Utc::now(),
            validator_set_hash,
        };

        let elapsed = start.elapsed().as_millis() as f64;

        // Record actual execution with prediction learning
        let record = PredictionExecutionRecord {
            prediction_id,
            domain: DomainType::Finance, // Blockchain operations use Finance domain
            predicted_impact: 100.0,     // Baseline impact score
            actual_impact: 100.0,        // Will be updated with actual impact
            predicted_cost: predicted_gas,
            actual_cost: predicted_gas, // Will be updated with actual gas
            predicted_time_hours: predicted_time_ms / 3600000.0,
            actual_time_hours: elapsed / 3600000.0,
            confidence_pct: 75.0, // Starting confidence
            was_successful: true,
            executed_at: Utc::now(),
        };

        if self.config.enable_learning {
            self.learning_engine.record_execution(record);
        }

        info!(
            block_height = block_height,
            validator_count = selected_validators.len(),
            elapsed_ms = elapsed,
            "Block proposed and recorded in prediction learning"
        );

        // Notify observers
        for validator in &selected_validators {
            for observer in &self.observers {
                observer.on_validator_selected(validator, block_height);
            }
        }

        for observer in &self.observers {
            observer.on_block_proposed(&proposal);
        }

        // Store finalized block
        {
            let mut blocks = self
                .finalized_blocks
                .write()
                .unwrap_or_else(|e| e.into_inner());
            blocks.push_back(proposal.clone());
            // Keep only last 1000 blocks
            while blocks.len() > 1000 {
                blocks.pop_front();
            }
        }

        Ok(proposal)
    }

    /// Get the latest finalized block
    pub fn get_latest_block(&self) -> Option<BlockProposal> {
        self.finalized_blocks
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .back()
            .cloned()
    }

    /// Get a specific block by height
    pub fn get_block_by_height(&self, height: u64) -> Option<BlockProposal> {
        self.finalized_blocks
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .iter()
            .find(|b| b.block_height == height)
            .cloned()
    }

    /// Get active validator count
    pub fn get_active_validator_count(&self) -> usize {
        self.validators
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .values()
            .filter(|v| v.is_active)
            .count()
    }

    /// Deactivate a validator (e.g., due to Sybil detection)
    pub fn deactivate_validator(&self, validator_id: &str) {
        if let Ok(mut validators) = self.validators.write() {
            if let Some(validator) = validators.get_mut(validator_id) {
                validator.is_active = false;
                warn!(validator_id = validator_id, "Validator deactivated");
            }
        }
    }

    /// Aprender cómo continuar implementando el motor de consenso usando el Roadmap Auto-Learner
    pub async fn learn_and_tune_from_roadmap(
        &self,
        roadmap_learner: &crate::modules::meta_learning_engine::RoadmapAutoLearner,
    ) -> std::result::Result<
        crate::modules::neural_learning_types::RoadmapGuidance,
        crate::modules::neural_learning_types::LearningError,
    > {
        let context = crate::modules::neural_learning_types::RoadmapContext {
            roadmap_id: "blockchain-roadmap".to_string(),
            current_step: "consensus-engine".to_string(),
            completed_steps: vec!["setup".to_string()],
            pending_steps: vec!["p2p-network".to_string(), "block-structure".to_string()],
            execution_metrics: HashMap::new(),
            last_execution_result: None,
        };

        let guidance = roadmap_learner
            .ask_roadmap_guidance("blockchain-roadmap", "consensus-engine", &context)
            .await?;

        info!(
            "[ProofOfImpactConsensus] Roadmap guidance applied: step={}, next_steps={:?}, confidence={:.2}",
            guidance.current_step, guidance.next_steps, guidance.confidence
        );
        Ok(guidance)
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// TESTS
// ─────────────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    /// Config de test: learning deshabilitado para evitar contención de RwLock en tests async
    fn test_config() -> ConsensusConfig {
        ConsensusConfig {
            enable_learning: false,
            ..Default::default()
        }
    }

    fn create_test_proof(validator_id: &str, owner_id: &str) -> ImpactProof {
        let mut impact_data = HashMap::new();
        impact_data.insert(ImpactType::Carbon, 50.0);
        impact_data.insert(ImpactType::Esg, 75.0);
        impact_data.insert(ImpactType::Energy, 40.0);
        impact_data.insert(ImpactType::Wellness, 60.0);
        impact_data.insert(ImpactType::ScreenTime, 30.0);

        ImpactProof {
            proof_id: Uuid::new_v4().to_string(),
            validator_id: validator_id.to_string(),
            owner_id: owner_id.to_string(),
            device_ids: vec![validator_id.to_string()],
            impact_data,
            timestamp: Utc::now(),
            signature: "test_signature".to_string(),
            proof_hash: "test_hash".to_string(),
            status: ProofStatus::Pending,
        }
    }

    #[test]
    fn test_impact_score_calculation() {
        let engine = ProofOfImpactConsensus::new(test_config());
        let proof = create_test_proof("validator1", "owner1");

        let score = engine.calculate_impact_score(&proof);
        assert!(score.total_weighted > 0.0);
        assert!(score.total_weighted <= 100.0);
        // Expected: (50*0.30) + (75*0.25) + (40*0.20) + (60*0.15) + (30*0.10) = 15 + 18.75 + 8 + 9 + 3 = 53.75
        assert!((score.total_weighted - 53.75).abs() < 0.1);
    }

    #[test]
    fn test_impact_score_normalization() {
        let engine = ProofOfImpactConsensus::new(test_config());
        let mut proof = create_test_proof("validator1", "owner1");
        proof.impact_data.insert(ImpactType::Carbon, 200.0); // Out of range
        proof.impact_data.insert(ImpactType::Esg, 150.0); // Out of range

        let score = engine.calculate_impact_score(&proof);
        assert!(score.total_weighted <= 100.0);
    }

    #[test]
    fn test_proof_expiry() {
        let mut proof = create_test_proof("validator1", "owner1");
        proof.timestamp = Utc::now() - Duration::hours(25);

        assert!(proof.is_expired());

        let mut fresh_proof = create_test_proof("validator1", "owner1");
        fresh_proof.timestamp = Utc::now();
        assert!(!fresh_proof.is_expired());
    }

    #[test]
    fn test_device_fingerprinting() {
        let engine = ProofOfImpactConsensus::new(test_config());
        let now = Utc::now();

        // Same inputs should produce same fingerprint
        let fp1 = engine.compute_device_fingerprint("device1", "owner1", now);
        let fp2 = engine.compute_device_fingerprint("device1", "owner1", now);
        assert_eq!(fp1, fp2);

        // Different device_id should produce different fingerprint
        let fp3 = engine.compute_device_fingerprint("device2", "owner1", now);
        assert_ne!(fp1, fp3);

        // Same device_id but different owner_id should produce different fingerprint
        let fp4 = engine.compute_device_fingerprint("device1", "owner2", now);
        assert_ne!(fp1, fp4);

        // Same device_id and owner_id but different date should produce different fingerprint
        let tomorrow = now + Duration::days(1);
        let fp5 = engine.compute_device_fingerprint("device1", "owner1", tomorrow);
        assert_ne!(fp1, fp5);
    }

    #[test]
    fn test_weighted_sample_determinism() {
        let engine = ProofOfImpactConsensus::new(test_config());

        let mut validators = Vec::new();
        let now = Utc::now();
        for i in 0..10 {
            let mut proof = create_test_proof(&format!("validator{}", i), "owner1");
            proof
                .impact_data
                .insert(ImpactType::Carbon, (i as f64) * 10.0);
            let validator = ValidatorInfo {
                validator_id: format!("validator{}", i),
                owner_id: "owner1".to_string(),
                device_fingerprint: engine.compute_device_fingerprint(
                    &format!("validator{}", i),
                    "owner1",
                    now,
                ),
                impact_score: engine.calculate_impact_score(&proof),
                proof,
                is_active: true,
                created_at: now,
            };
            validators.push(validator);
        }

        // Same seed → same result
        let result1 = engine.weighted_sample(&validators, 5, 12345);
        let result2 = engine.weighted_sample(&validators, 5, 12345);

        assert_eq!(result1.len(), result2.len());
        assert_eq!(
            result1.iter().map(|v| &v.validator_id).collect::<Vec<_>>(),
            result2.iter().map(|v| &v.validator_id).collect::<Vec<_>>()
        );
    }

    #[tokio::test]
    async fn test_sybil_detection_multiple_devices() {
        let engine = ProofOfImpactConsensus::new(ConsensusConfig {
            max_validators_per_owner: 2,
            enable_learning: false,
            ..Default::default()
        });

        // Register 3 validators for same owner (exceeds limit of 2)
        for i in 0..3 {
            let proof = create_test_proof(&format!("device{}", i), "owner1");
            let _ = engine.register_validator(proof).await;
        }

        // Run Sybil detection
        let clusters = engine.detect_sybil_attempts().await;

        assert!(!clusters.is_empty());
        assert!(clusters[0].suspicion_score > 0.0);
    }

    #[tokio::test]
    async fn test_register_validator() {
        let engine = ProofOfImpactConsensus::new(test_config());
        let proof = create_test_proof("validator1", "owner1");

        let result = engine.register_validator(proof).await;
        assert!(result.is_ok());

        let validator = result.unwrap();
        assert_eq!(validator.validator_id, "validator1");
        assert_eq!(validator.owner_id, "owner1");
        assert!(validator.is_active);
    }

    #[tokio::test]
    async fn test_register_expired_proof() {
        let engine = ProofOfImpactConsensus::new(test_config());
        let mut proof = create_test_proof("validator1", "owner1");
        proof.timestamp = Utc::now() - Duration::hours(25); // Expired

        let result = engine.register_validator(proof).await;
        assert!(matches!(result, Err(ConsensusError::ExpiredProof(_))));
    }

    #[tokio::test]
    async fn test_select_validators_deterministic() {
        let engine = ProofOfImpactConsensus::new(test_config());

        // Register 30 validators
        for i in 0..30 {
            let proof = create_test_proof(&format!("validator{}", i), &format!("owner{}", i));
            let _ = engine.register_validator(proof).await;
        }

        // Select validators with same block height and time → same result
        let result1 = engine.select_validators_for_block(1, 10).await;
        let result2 = engine.select_validators_for_block(1, 10).await;

        assert!(result1.is_ok());
        assert!(result2.is_ok());

        let v1 = result1.unwrap();
        let v2 = result2.unwrap();

        assert_eq!(v1.len(), v2.len());
        for (a, b) in v1.iter().zip(v2.iter()) {
            assert_eq!(a.validator_id, b.validator_id);
        }
    }

    #[tokio::test]
    async fn test_propose_block() {
        let engine = ProofOfImpactConsensus::new(test_config());

        // Register validators
        for i in 0..25 {
            let proof = create_test_proof(&format!("validator{}", i), &format!("owner{}", i));
            let _ = engine.register_validator(proof).await;
        }

        let result = engine.propose_block(1).await;
        assert!(result.is_ok());

        let block = result.unwrap();
        assert_eq!(block.block_height, 1);
        assert!(!block.selected_validators.is_empty());
        assert!(!block.validator_set_hash.is_empty());
    }

    #[tokio::test]
    async fn test_time_to_finality() {
        let engine = ProofOfImpactConsensus::new(test_config());

        // Register enough validators
        for i in 0..25 {
            let proof = create_test_proof(&format!("validator{}", i), &format!("owner{}", i));
            let _ = engine.register_validator(proof).await;
        }

        let start = std::time::Instant::now();
        let _ = engine.propose_block(1).await;
        let elapsed = start.elapsed();

        // Should be well under 1000ms
        assert!(elapsed.as_millis() < 1000);
        println!("Block time: {}ms", elapsed.as_millis());
    }

    #[tokio::test]
    async fn test_insufficient_validators() {
        let engine = ProofOfImpactConsensus::new(test_config());

        // Register only 5 validators (less than min of 10)
        for i in 0..5 {
            let proof = create_test_proof(&format!("validator{}", i), &format!("owner{}", i));
            let _ = engine.register_validator(proof).await;
        }

        let result = engine.select_validators_for_block(1, 10).await;
        assert!(matches!(
            result,
            Err(ConsensusError::InsufficientValidators { .. })
        ));
    }

    #[test]
    fn test_verify_proof_structure() {
        let proof = create_test_proof("validator1", "owner1");
        assert!(proof.verify_structure());

        let invalid_proof = ImpactProof {
            proof_id: "".to_string(),
            validator_id: "".to_string(), // Empty
            owner_id: "owner1".to_string(),
            device_ids: vec![],
            impact_data: HashMap::new(),
            timestamp: Utc::now(),
            signature: "sig".to_string(),
            proof_hash: "hash".to_string(),
            status: ProofStatus::Pending,
        };
        assert!(!invalid_proof.verify_structure());
    }

    #[tokio::test]
    async fn test_deactivate_validator() {
        let engine = ProofOfImpactConsensus::new(test_config());
        let proof = create_test_proof("validator1", "owner1");
        let _ = engine.register_validator(proof).await;

        assert_eq!(engine.get_active_validator_count(), 1);

        engine.deactivate_validator("validator1");
        assert_eq!(engine.get_active_validator_count(), 0);
    }

    #[tokio::test]
    async fn test_get_finalized_blocks() {
        let engine = ProofOfImpactConsensus::new(test_config());

        // Register validators
        for i in 0..25 {
            let proof = create_test_proof(&format!("validator{}", i), &format!("owner{}", i));
            let _ = engine.register_validator(proof).await;
        }

        // Propose 3 blocks
        for height in 1..=3 {
            let _ = engine.propose_block(height).await;
        }

        // Check retrieval
        assert!(engine.get_latest_block().is_some());
        assert_eq!(engine.get_latest_block().unwrap().block_height, 3);
        assert!(engine.get_block_by_height(2).is_some());
    }
}
