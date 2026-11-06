//! Mempool for ByeBut Chain
//!
//! Concurrent transaction mempool using Tokio RwLock:
//! - Thread-safe access for multiple producers/consumers
//! - Priority queuing for impact transactions
//! - Size limits and expiration

use crate::transaction::Transaction;
use chrono::{DateTime, Utc};
use parking_lot::RwLock;
use std::collections::VecDeque;
use std::sync::Arc;
use thiserror::Error;

/// Mempool errors
#[derive(Error, Debug)]
pub enum MempoolError {
    #[error("Mempool is full (max size: {0})")]
    MempoolFull(usize),

    #[error("Transaction already exists in mempool")]
    TransactionExists,

    #[error("Transaction expired")]
    TransactionExpired,

    #[error("Mempool is empty")]
    MempoolEmpty,
}

/// Result type for mempool operations
pub type Result<T> = std::result::Result<T, MempoolError>;

/// Mempool configuration
#[derive(Debug, Clone)]
pub struct MempoolConfig {
    /// Maximum number of transactions in mempool
    pub max_size: usize,
    /// Transaction expiration time (seconds)
    pub tx_expiration_secs: i64,
}

impl Default for MempoolConfig {
    fn default() -> Self {
        Self {
            max_size: 10000,
            tx_expiration_secs: 3600, // 1 hour
        }
    }
}

/// Transaction entry with metadata
#[derive(Debug, Clone)]
struct MempoolEntry {
    /// Transaction
    tx: Transaction,
    /// Timestamp when added to mempool
    added_at: DateTime<Utc>,
    /// Priority score (higher = more important)
    priority: u64,
}

/// Concurrent mempool for transactions
pub struct Mempool {
    /// Transaction queue
    queue: Arc<RwLock<VecDeque<MempoolEntry>>>,
    /// Transaction hash lookup (for deduplication)
    tx_hashes: Arc<RwLock<std::collections::HashSet<[u8; 32]>>>,
    /// Configuration
    config: MempoolConfig,
}

impl Mempool {
    /// Create a new mempool
    pub fn new(config: MempoolConfig) -> Self {
        Self {
            queue: Arc::new(RwLock::new(VecDeque::new())),
            tx_hashes: Arc::new(RwLock::new(std::collections::HashSet::new())),
            config,
        }
    }

    /// Create with default configuration
    pub fn default() -> Self {
        Self::new(MempoolConfig::default())
    }

    /// Add a transaction to the mempool
    pub fn add_transaction(&self, tx: Transaction) -> Result<()> {
        let tx_hash = tx.hash();

        // Check for duplicate
        {
            let hashes = self.tx_hashes.read();
            if hashes.contains(&tx_hash) {
                return Err(MempoolError::TransactionExists);
            }
        }

        // Check mempool size
        {
            let queue = self.queue.read();
            if queue.len() >= self.config.max_size {
                return Err(MempoolError::MempoolFull(self.config.max_size));
            }
        }

        // Calculate priority (impact transactions get higher priority)
        let priority = self.calculate_priority(&tx);

        // Add to mempool
        {
            let mut queue = self.queue.write();
            let mut hashes = self.tx_hashes.write();

            let entry = MempoolEntry {
                tx,
                added_at: Utc::now(),
                priority,
            };

            // Insert in priority order (highest priority at front)
            let insert_pos = queue
                .iter()
                .position(|e| e.priority < priority)
                .unwrap_or(queue.len());

            queue.insert(insert_pos, entry);
            hashes.insert(tx_hash);
        }

        Ok(())
    }

    /// Get the next transaction from the mempool
    pub fn get_next_transaction(&self) -> Result<Transaction> {
        let mut queue = self.queue.write();
        let mut hashes = self.tx_hashes.write();

        // Remove expired transactions
        let now = Utc::now();
        while let Some(entry) = queue.front() {
            let age = now.signed_duration_since(entry.added_at);
            if age.num_seconds() > self.config.tx_expiration_secs {
                let expired = queue.pop_front().unwrap();
                hashes.remove(&expired.tx.hash());
            } else {
                break;
            }
        }

        // Get next transaction
        let entry = queue.pop_front().ok_or(MempoolError::MempoolEmpty)?;
        hashes.remove(&entry.tx.hash());

        Ok(entry.tx)
    }

    /// Peek at the next transaction without removing it
    pub fn peek_next_transaction(&self) -> Result<Transaction> {
        let queue = self.queue.read();

        // Remove expired transactions temporarily for peek
        let now = Utc::now();
        let valid_entry = queue
            .iter()
            .find(|e| {
                let age = now.signed_duration_since(e.added_at);
                age.num_seconds() <= self.config.tx_expiration_secs
            })
            .ok_or(MempoolError::MempoolEmpty)?;

        Ok(valid_entry.tx.clone())
    }

    /// Get all transactions from the mempool (clears it)
    pub fn drain_transactions(&self) -> Vec<Transaction> {
        let mut queue = self.queue.write();
        let mut hashes = self.tx_hashes.write();

        let txs: Vec<Transaction> = queue.drain(..).map(|e| e.tx).collect();
        hashes.clear();

        txs
    }

    /// Get a batch of transactions for block creation
    pub fn get_batch(&self, max_size: usize) -> Vec<Transaction> {
        let mut queue = self.queue.write();
        let mut hashes = self.tx_hashes.write();

        let now = Utc::now();
        let batch_size = max_size.min(queue.len());

        let mut batch = Vec::with_capacity(batch_size);

        for _ in 0..batch_size {
            if let Some(entry) = queue.pop_front() {
                let age = now.signed_duration_since(entry.added_at);
                if age.num_seconds() <= self.config.tx_expiration_secs {
                    hashes.remove(&entry.tx.hash());
                    batch.push(entry.tx);
                }
            }
        }

        batch
    }

    /// Remove a specific transaction from the mempool
    pub fn remove_transaction(&self, tx_hash: &[u8; 32]) -> bool {
        let mut queue = self.queue.write();
        let mut hashes = self.tx_hashes.write();

        if let Some(pos) = queue.iter().position(|e| e.tx.hash() == *tx_hash) {
            queue.remove(pos);
            hashes.remove(tx_hash);
            true
        } else {
            false
        }
    }

    /// Get the current size of the mempool
    pub fn size(&self) -> usize {
        self.queue.read().len()
    }

    /// Check if mempool is empty
    pub fn is_empty(&self) -> bool {
        self.queue.read().is_empty()
    }

    /// Clear all transactions from the mempool
    pub fn clear(&self) {
        let mut queue = self.queue.write();
        let mut hashes = self.tx_hashes.write();
        queue.clear();
        hashes.clear();
    }

    /// Remove expired transactions
    pub fn remove_expired(&self) -> usize {
        let mut queue = self.queue.write();
        let mut hashes = self.tx_hashes.write();

        let now = Utc::now();
        let initial_len = queue.len();

        queue.retain(|entry| {
            let age = now.signed_duration_since(entry.added_at);
            let is_valid = age.num_seconds() <= self.config.tx_expiration_secs;
            if !is_valid {
                hashes.remove(&entry.tx.hash());
            }
            is_valid
        });

        initial_len - queue.len()
    }

    /// Calculate priority for a transaction
    fn calculate_priority(&self, tx: &Transaction) -> u64 {
        // Impact transactions get highest priority
        match &tx.tx_type {
            crate::transaction::TransactionType::RecordImpact { .. } => 1000,
            crate::transaction::TransactionType::MintCarbonCredit { .. } => 900,
            crate::transaction::TransactionType::StakeImpact { .. } => 800,
            crate::transaction::TransactionType::UnstakeImpact { .. } => 800,
            _ => 100, // Default priority
        }
    }

    /// Get mempool statistics
    pub fn stats(&self) -> MempoolStats {
        let queue = self.queue.read();
        let now = Utc::now();

        let total = queue.len();
        let expired = queue
            .iter()
            .filter(|e| {
                let age = now.signed_duration_since(e.added_at);
                age.num_seconds() > self.config.tx_expiration_secs
            })
            .count();

        let impact_txs = queue
            .iter()
            .filter(|e| {
                matches!(
                    &e.tx.tx_type,
                    crate::transaction::TransactionType::RecordImpact { .. }
                )
            })
            .count();

        MempoolStats {
            total,
            valid: total - expired,
            expired,
            impact_txs,
            max_size: self.config.max_size,
        }
    }

    /// Set added_at timestamp for first transaction (for testing only)
    #[cfg(test)]
    pub fn set_first_transaction_timestamp(&self, timestamp: DateTime<Utc>) {
        let mut queue = self.queue.write();
        if let Some(entry) = queue.front_mut() {
            entry.added_at = timestamp;
        }
    }
}

/// Mempool statistics
#[derive(Debug, Clone)]
pub struct MempoolStats {
    /// Total transactions in mempool
    pub total: usize,
    /// Valid (non-expired) transactions
    pub valid: usize,
    /// Expired transactions
    pub expired: usize,
    /// Impact-related transactions
    pub impact_txs: usize,
    /// Maximum mempool size
    pub max_size: usize,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::transaction::TransactionType;

    #[test]
    fn test_mempool_creation() {
        let mempool = Mempool::default();
        assert_eq!(mempool.size(), 0);
        assert!(mempool.is_empty());
    }

    #[test]
    fn test_add_transaction() {
        let mempool = Mempool::default();
        let tx = Transaction::new(
            TransactionType::Transfer {
                from: [0u8; 32],
                to: [1u8; 32],
                amount: 1000,
            },
            0,
            vec![],
        );

        assert!(mempool.add_transaction(tx).is_ok());
        assert_eq!(mempool.size(), 1);
    }

    #[test]
    fn test_duplicate_transaction() {
        let mempool = Mempool::default();
        let tx = Transaction::new(
            TransactionType::Transfer {
                from: [0u8; 32],
                to: [1u8; 32],
                amount: 1000,
            },
            0,
            vec![],
        );

        assert!(mempool.add_transaction(tx.clone()).is_ok());
        assert!(matches!(
            mempool.add_transaction(tx),
            Err(MempoolError::TransactionExists)
        ));
    }

    #[test]
    fn test_get_next_transaction() {
        let mempool = Mempool::default();
        let tx = Transaction::new(
            TransactionType::Transfer {
                from: [0u8; 32],
                to: [1u8; 32],
                amount: 1000,
            },
            0,
            vec![],
        );

        mempool.add_transaction(tx).unwrap();
        let retrieved = mempool.get_next_transaction().unwrap();

        assert_eq!(retrieved.nonce, 0);
        assert_eq!(mempool.size(), 0);
    }

    #[test]
    fn test_impact_transaction_priority() {
        let mempool = Mempool::default();

        // Add regular transaction
        let regular_tx = Transaction::new(
            TransactionType::Transfer {
                from: [0u8; 32],
                to: [1u8; 32],
                amount: 1000,
            },
            0,
            vec![],
        );
        mempool.add_transaction(regular_tx).unwrap();

        // Add impact transaction (should come first)
        let impact_tx = Transaction::new(
            TransactionType::RecordImpact {
                entity: [2u8; 32],
                impact_type: crate::transaction::ImpactType::CarbonOffset,
                amount: 1000,
                proof: crate::block::ImpactProof {
                    impact_type: "carbon_offset".to_string(),
                    amount: 1000,
                    timestamp: Utc::now(),
                    verifier: [3u8; 32],
                    merkle_root: [4u8; 32],
                    methodology: "GRI".to_string(),
                    evidence_url: "https://example.com".to_string(),
                },
            },
            1,
            vec![],
        );
        mempool.add_transaction(impact_tx).unwrap();

        // Impact transaction should be retrieved first
        let first = mempool.get_next_transaction().unwrap();
        assert!(matches!(first.tx_type, TransactionType::RecordImpact { .. }));
    }

    #[test]
    fn test_mempool_stats() {
        let mempool = Mempool::default();
        let stats = mempool.stats();

        assert_eq!(stats.total, 0);
        assert_eq!(stats.valid, 0);
        assert_eq!(stats.expired, 0);
        assert_eq!(stats.impact_txs, 0);
    }
}
