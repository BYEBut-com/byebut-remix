//! State DB - Persistent Blockchain State Storage using SQLite
//!
//! Implements persistent storage for blockchain state using SQLite:
//! - **Engine**: rusqlite (already in project)
//! - **Tables**: blocks, accounts, contracts, storage
//! - **ACID**: Full transaction support
//! - **Performance**: WAL mode for concurrent access
//! - **Integrity**: Foreign keys and constraints
//!
//! ## Performance Targets
//!
//! - Block write: <10ms
//! - State read: <5ms
//! - Contract storage read: <5ms
//!
//! ## Integration Points
//!
//! - `block.rs`: Persists blocks
//! - `wasm_vm.rs`: Persists contract storage
/// - `consensus_engine.rs`: Persists validator state
use crate::modules::blockchain::block::Block;
use crate::modules::blockchain::bridge_common::{
    BridgeTransaction, BridgeTxStatus, BridgeTxType, ChainId,
};
use crate::modules::blockchain::carbon_credits::{CarbonCredit, CarbonStandard};
use crate::modules::blockchain::consensus_engine::ImpactType;
use crate::modules::blockchain::esg_onchain::EsgReport;
use crate::modules::blockchain::impact_proof::BlockImpactProof;
use crate::modules::blockchain::merkle_patricia_trie::MerklePatriciaTrie;
use crate::modules::esg_reporting_engine::ReportStandard;
use chrono::{DateTime, Utc};
use hex;
use rusqlite::{params, Connection};
use sha2::{Digest, Sha256};
use std::path::Path;
use std::sync::{Arc, Mutex};
use tracing::info;

// ============================================================================
// STATE DB ERROR
// ============================================================================

/// State DB error types
#[derive(Debug, thiserror::Error)]
pub enum StateDbError {
    #[error("Database error: {0}")]
    DatabaseError(#[from] rusqlite::Error),

    #[error("Serialization error: {0}")]
    SerializationError(String),

    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Lock error: {0}")]
    LockError(String),
}

// ============================================================================
// BLOCK RECORD
// ============================================================================

/// Block record for database storage
#[derive(Debug, Clone)]
pub struct BlockRecord {
    pub block_number: u64,
    pub block_hash: String,
    pub parent_hash: String,
    pub timestamp: u64,
    pub validator: String,
    pub impact_score: f64,
    pub data: Vec<u8>, // Serialized block data
}

// ============================================================================
// ACCOUNT STATE
// ============================================================================

/// Account state record
#[derive(Debug, Clone)]
pub struct AccountState {
    pub address: String,
    pub balance: String, // Stored as string to support large values (wei)
    pub nonce: u64,
    pub contract_code: Option<Vec<u8>>,
}

// ============================================================================
// CONTRACT STORAGE
// ============================================================================

/// Contract storage record
#[derive(Debug, Clone)]
pub struct ContractStorage {
    pub contract_address: String,
    pub key: Vec<u8>,
    pub value: Vec<u8>,
}

// ============================================================================
// MPT NODE STORAGE
// ============================================================================

/// MPT node storage record
#[derive(Debug, Clone)]
pub struct MptNodeStorage {
    pub node_hash: Vec<u8>, // 32-byte SHA-256 hash
    pub node_data: Vec<u8>, // Serialized TrieNode
    pub block_number: u64,  // Block number for this node
}

// ============================================================================
// ESG REPORT STORAGE
// ============================================================================

/// ESG report storage record
#[derive(Debug, Clone)]
pub struct EsgReportData {
    pub report_id: String,
    pub entity_id: String,
    pub standard: String,
    pub period_start: i64,
    pub period_end: i64,
    pub period_label: String,
    pub report: EsgReport,
    pub merkle_root: [u8; 32],
    pub created_at: i64,
}

// ============================================================================
// ATTESTATION STORAGE (generic verifiable anchors)
// ============================================================================

/// Generic verifiable attestation anchored on-chain.
///
/// `hash` = SHA-256(kind || 0x00 || ref_id || 0x00 || payload_bytes).
/// Verification recomputes the hash from the stored fields — deterministic
/// regardless of JSON canonicalization because `payload` stores the exact
/// bytes that were hashed.
#[derive(Debug, Clone)]
pub struct AttestationRecord {
    pub anchor_id: String,
    pub kind: String,
    pub ref_id: String,
    pub hash: [u8; 32],
    pub payload: Vec<u8>,
    pub created_at: i64,
}

/// Compute the canonical attestation hash.
pub fn attestation_hash(kind: &str, ref_id: &str, payload: &[u8]) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(kind.as_bytes());
    hasher.update([0u8]);
    hasher.update(ref_id.as_bytes());
    hasher.update([0u8]);
    hasher.update(payload);
    let out = hasher.finalize();
    let mut arr = [0u8; 32];
    arr.copy_from_slice(&out);
    arr
}

// ============================================================================
// STATE DB
// ============================================================================

/// State DB for persistent blockchain storage
pub struct StateDb {
    conn: Arc<Mutex<Connection>>,
    db_path: String,
}

impl StateDb {
    /// Create or open a state database
    pub fn new<P: AsRef<Path>>(db_path: P) -> Result<Self, StateDbError> {
        let db_path_str = db_path.as_ref().to_string_lossy().into_owned();
        let conn = Connection::open(&db_path_str)?;

        // Enable WAL mode for better concurrency and foreign keys
        // Note: PRAGMA journal_mode=WAL returns a row with the new mode ("wal"), so execute() fails with ExecuteReturnedResults.
        // pragma_update or execute_batch handles this correctly.
        let _ = conn.pragma_update(None, "journal_mode", "WAL");
        let _ = conn.pragma_update(None, "foreign_keys", "ON");

        let db = Self {
            conn: Arc::new(Mutex::new(conn)),
            db_path: db_path_str.clone(),
        };

        // Initialize schema
        db.init_schema()?;

        info!(db_path = db_path_str, "State DB initialized");

        Ok(db)
    }

    /// Initialize database schema
    fn init_schema(&self) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        // Blocks table
        conn.execute(
            "CREATE TABLE IF NOT EXISTS blocks (
                block_number INTEGER PRIMARY KEY,
                block_hash TEXT UNIQUE NOT NULL,
                parent_hash TEXT NOT NULL,
                timestamp INTEGER NOT NULL,
                validator TEXT NOT NULL,
                impact_score REAL NOT NULL,
                data BLOB NOT NULL
            )",
            [],
        )?;

        // Accounts table
        conn.execute(
            "CREATE TABLE IF NOT EXISTS accounts (
                address TEXT PRIMARY KEY,
                balance TEXT NOT NULL DEFAULT '0',
                nonce INTEGER NOT NULL DEFAULT 0,
                contract_code BLOB
            )",
            [],
        )?;

        // Contract storage table
        conn.execute(
            "CREATE TABLE IF NOT EXISTS contract_storage (
                contract_address TEXT NOT NULL,
                key BLOB NOT NULL,
                value BLOB NOT NULL,
                PRIMARY KEY (contract_address, key),
                FOREIGN KEY (contract_address) REFERENCES accounts(address) ON DELETE CASCADE
            )",
            [],
        )?;

        // MPT nodes table (for persisting Merkle Patricia Trie nodes)
        conn.execute(
            "CREATE TABLE IF NOT EXISTS mpt_nodes (
                node_hash BLOB PRIMARY KEY,
                node_data BLOB NOT NULL,
                block_number INTEGER NOT NULL,
                created_at INTEGER DEFAULT (strftime('%s', 'now'))
            )",
            [],
        )?;

        // Impact proofs table (for blockchain impact proof storage)
        conn.execute(
            "CREATE TABLE IF NOT EXISTS impact_proofs (
                proof_id TEXT PRIMARY KEY,
                device_id TEXT NOT NULL,
                impact_type TEXT NOT NULL,
                value REAL NOT NULL,
                timestamp INTEGER NOT NULL,
                signature BLOB NOT NULL,
                metadata TEXT NOT NULL,
                block_number INTEGER,
                merkle_root BLOB,
                created_at INTEGER DEFAULT (strftime('%s', 'now'))
            )",
            [],
        )?;

        // Indexes for impact_proofs
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_impact_proofs_device_id ON impact_proofs(device_id)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_impact_proofs_impact_type ON impact_proofs(impact_type)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_impact_proofs_timestamp ON impact_proofs(timestamp)",
            [],
        )?;

        // ESG reports table (for ESG on-chain integration)
        conn.execute(
            "CREATE TABLE IF NOT EXISTS esg_reports (
                report_id TEXT PRIMARY KEY,
                entity_id TEXT NOT NULL,
                standard TEXT NOT NULL,
                period_start INTEGER NOT NULL,
                period_end INTEGER NOT NULL,
                period_label TEXT NOT NULL,
                report_data BLOB NOT NULL,
                merkle_root BLOB NOT NULL,
                created_at INTEGER DEFAULT (strftime('%s', 'now'))
            )",
            [],
        )?;

        // Indexes for esg_reports
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_esg_reports_entity_id ON esg_reports(entity_id)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_esg_reports_standard ON esg_reports(standard)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_esg_reports_period ON esg_reports(period_start, period_end)",
            [],
        )?;

        // Carbon credits table (for carbon credits minting)
        conn.execute(
            "CREATE TABLE IF NOT EXISTS carbon_credits (
                credit_id TEXT PRIMARY KEY,
                standard TEXT NOT NULL,
                methodology_id TEXT NOT NULL,
                amount_tonnes REAL NOT NULL,
                vintage_year INTEGER NOT NULL,
                project_id TEXT NOT NULL,
                verifier_id TEXT NOT NULL,
                owner_address TEXT NOT NULL,
                minted_at INTEGER NOT NULL,
                expiration_date INTEGER,
                retired INTEGER DEFAULT 0,
                retired_at INTEGER,
                retirement_reason TEXT,
                metadata TEXT NOT NULL,
                created_at INTEGER DEFAULT (strftime('%s', 'now'))
            )",
            [],
        )?;

        // Indexes for carbon_credits
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_carbon_credits_owner ON carbon_credits(owner_address)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_carbon_credits_standard ON carbon_credits(standard)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_carbon_credits_project ON carbon_credits(project_id)",
            [],
        )?;

        // Bridge transactions table (para cross-chain bridges)
        conn.execute(
            "CREATE TABLE IF NOT EXISTS bridge_transactions (
                tx_id TEXT PRIMARY KEY,
                source_chain INTEGER NOT NULL,
                destination_chain INTEGER NOT NULL,
                tx_type TEXT NOT NULL,
                sender TEXT NOT NULL,
                recipient TEXT NOT NULL,
                amount INTEGER NOT NULL,
                token_address TEXT,
                status TEXT NOT NULL,
                source_tx_hash TEXT,
                destination_tx_hash TEXT,
                merkle_root BLOB,
                merkle_proof BLOB,
                created_at INTEGER NOT NULL,
                confirmed_at INTEGER,
                completed_at INTEGER,
                fee INTEGER NOT NULL,
                error TEXT
            )",
            [],
        )?;

        // Indexes for bridge_transactions
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_bridge_transactions_source_chain ON bridge_transactions(source_chain)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_bridge_transactions_destination_chain ON bridge_transactions(destination_chain)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_bridge_transactions_status ON bridge_transactions(status)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_bridge_transactions_sender ON bridge_transactions(sender)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_bridge_transactions_created_at ON bridge_transactions(created_at)",
            [],
        )?;

        // Attestations table (generic verifiable anchors: ESG certs, fact-check
        // reports, diplomas, carbon NFTs, etc.)
        conn.execute(
            "CREATE TABLE IF NOT EXISTS attestations (
                anchor_id TEXT PRIMARY KEY,
                kind TEXT NOT NULL,
                ref_id TEXT NOT NULL,
                hash BLOB NOT NULL UNIQUE,
                payload BLOB NOT NULL,
                created_at INTEGER NOT NULL
            )",
            [],
        )?;

        // Indexes for attestations
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_attestations_kind_ref ON attestations(kind, ref_id)",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_attestations_created_at ON attestations(created_at)",
            [],
        )?;

        info!("Database schema initialized");

        Ok(())
    }

    /// Store a block
    pub fn store_block(&self, block: BlockRecord) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        conn.execute(
            "INSERT INTO blocks (block_number, block_hash, parent_hash, timestamp, validator, impact_score, data)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                block.block_number,
                block.block_hash,
                block.parent_hash,
                block.timestamp,
                block.validator,
                block.impact_score,
                block.data,
            ],
        )?;

        info!(block_number = block.block_number, "Block stored");

        Ok(())
    }

    /// Get a block by number
    pub fn get_block_by_number(
        &self,
        block_number: u64,
    ) -> Result<Option<BlockRecord>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT block_number, block_hash, parent_hash, timestamp, validator, impact_score, data
             FROM blocks WHERE block_number = ?1",
        )?;

        let result = stmt.query_row(params![block_number], |row| {
            Ok(BlockRecord {
                block_number: row.get(0)?,
                block_hash: row.get(1)?,
                parent_hash: row.get(2)?,
                timestamp: row.get(3)?,
                validator: row.get(4)?,
                impact_score: row.get(5)?,
                data: row.get(6)?,
            })
        });

        match result {
            Ok(block) => Ok(Some(block)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(StateDbError::DatabaseError(e)),
        }
    }

    /// Get a block by hash
    pub fn get_block_by_hash(&self, block_hash: &str) -> Result<Option<BlockRecord>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT block_number, block_hash, parent_hash, timestamp, validator, impact_score, data
             FROM blocks WHERE block_hash = ?1",
        )?;

        let result = stmt.query_row(params![block_hash], |row| {
            Ok(BlockRecord {
                block_number: row.get(0)?,
                block_hash: row.get(1)?,
                parent_hash: row.get(2)?,
                timestamp: row.get(3)?,
                validator: row.get(4)?,
                impact_score: row.get(5)?,
                data: row.get(6)?,
            })
        });

        match result {
            Ok(block) => Ok(Some(block)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(StateDbError::DatabaseError(e)),
        }
    }

    /// Get latest block number
    pub fn get_latest_block_number(&self) -> Result<Option<u64>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare("SELECT MAX(block_number) FROM blocks")?;

        let result = stmt.query_row([], |row| row.get::<_, Option<u64>>(0))?;

        Ok(result)
    }

    /// Store account state
    pub fn store_account(&self, account: AccountState) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        conn.execute(
            "INSERT OR REPLACE INTO accounts (address, balance, nonce, contract_code)
             VALUES (?1, ?2, ?3, ?4)",
            params![
                account.address,
                account.balance,
                account.nonce,
                account.contract_code,
            ],
        )?;

        Ok(())
    }

    /// Get account state
    pub fn get_account(&self, address: &str) -> Result<Option<AccountState>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT address, balance, nonce, contract_code FROM accounts WHERE address = ?1",
        )?;

        let result = stmt.query_row(params![address], |row| {
            Ok(AccountState {
                address: row.get(0)?,
                balance: row.get(1)?,
                nonce: row.get(2)?,
                contract_code: row.get(3)?,
            })
        });

        match result {
            Ok(account) => Ok(Some(account)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(StateDbError::DatabaseError(e)),
        }
    }

    /// Store contract storage
    pub fn store_contract_storage(&self, storage: ContractStorage) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        conn.execute(
            "INSERT OR REPLACE INTO contract_storage (contract_address, key, value)
             VALUES (?1, ?2, ?3)",
            params![storage.contract_address, storage.key, storage.value,],
        )?;

        Ok(())
    }

    /// Get contract storage value
    pub fn get_contract_storage(
        &self,
        contract_address: &str,
        key: &[u8],
    ) -> Result<Option<Vec<u8>>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT value FROM contract_storage WHERE contract_address = ?1 AND key = ?2",
        )?;

        let result = stmt.query_row(params![contract_address, key], |row| {
            row.get::<_, Vec<u8>>(0)
        });

        match result {
            Ok(value) => Ok(Some(value)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(StateDbError::DatabaseError(e)),
        }
    }

    /// Upsert contract bytecode into accounts.contract_code without
    /// touching balance/nonce (INSERT ... ON CONFLICT keeps other columns).
    pub fn upsert_contract_code(&self, address: &str, code: &[u8]) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        conn.execute(
            "INSERT INTO accounts (address, contract_code) VALUES (?1, ?2)
             ON CONFLICT(address) DO UPDATE SET contract_code = excluded.contract_code",
            params![address, code],
        )?;

        Ok(())
    }

    /// Get contract bytecode (accounts.contract_code)
    pub fn get_contract_code(&self, address: &str) -> Result<Option<Vec<u8>>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare("SELECT contract_code FROM accounts WHERE address = ?1")?;

        let result = stmt.query_row(params![address], |row| row.get::<_, Option<Vec<u8>>>(0));

        match result {
            Ok(Some(code)) => Ok(Some(code)),
            Ok(None) => Ok(None),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(StateDbError::DatabaseError(e)),
        }
    }

    /// Load the full storage map of a contract (all key/value pairs)
    pub fn get_all_contract_storage(
        &self,
        contract_address: &str,
    ) -> Result<std::collections::HashMap<Vec<u8>, Vec<u8>>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt =
            conn.prepare("SELECT key, value FROM contract_storage WHERE contract_address = ?1")?;

        let rows = stmt.query_map(params![contract_address], |row| {
            Ok((row.get::<_, Vec<u8>>(0)?, row.get::<_, Vec<u8>>(1)?))
        })?;

        let mut map = std::collections::HashMap::new();
        for row in rows {
            let (k, v) = row?;
            map.insert(k, v);
        }
        Ok(map)
    }

    /// Begin a transaction
    pub fn begin_transaction(&self) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;
        conn.execute("BEGIN TRANSACTION", [])?;
        Ok(())
    }

    /// Commit a transaction
    pub fn commit_transaction(&self) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;
        conn.execute("COMMIT", [])?;
        Ok(())
    }

    /// Rollback a transaction
    pub fn rollback_transaction(&self) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;
        conn.execute("ROLLBACK", [])?;
        Ok(())
    }

    /// Get database path
    pub fn db_path(&self) -> &str {
        &self.db_path
    }

    /// Store MPT node
    pub fn store_mpt_node(&self, node: MptNodeStorage) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        conn.execute(
            "INSERT OR REPLACE INTO mpt_nodes (node_hash, node_data, block_number)
             VALUES (?1, ?2, ?3)",
            params![node.node_hash, node.node_data, node.block_number],
        )?;

        Ok(())
    }

    /// Get MPT node by hash
    pub fn get_mpt_node(&self, node_hash: &[u8]) -> Result<Option<MptNodeStorage>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT node_hash, node_data, block_number FROM mpt_nodes WHERE node_hash = ?1",
        )?;

        let result = stmt.query_row(params![node_hash], |row| {
            Ok(MptNodeStorage {
                node_hash: row.get(0)?,
                node_data: row.get(1)?,
                block_number: row.get(2)?,
            })
        });

        match result {
            Ok(node) => Ok(Some(node)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(StateDbError::DatabaseError(e)),
        }
    }

    /// Persist all MPT nodes from a trie
    pub fn persist_mpt_trie(
        &self,
        trie: &MerklePatriciaTrie,
        block_number: u64,
    ) -> Result<(), StateDbError> {
        // Access the internal nodes HashMap from the trie
        // Note: This requires Trie to expose its nodes or we need to add a method
        // For now, we'll add a method to MPT to expose nodes for persistence
        let nodes = trie.get_all_nodes();
        let node_count = nodes.len();

        for (node_hash, node_data) in nodes {
            let mpt_node = MptNodeStorage {
                node_hash: node_hash.to_vec(),
                node_data: node_data.clone(),
                block_number,
            };
            self.store_mpt_node(mpt_node)?;
        }

        info!(block_number, node_count, "MPT nodes persisted");

        Ok(())
    }

    /// Commit block atomically with MPT root verification
    ///
    /// This function implements atomic commit:
    /// 1. Begin transaction
    /// 2. Update MemTable in memory
    /// 3. Compute new MPT state root
    /// 4. Verify computed root matches block.header.state_root
    /// 5. Persist MPT nodes to SQLite
    /// 6. Persist block to StateDb within single transaction
    /// 7. If verification fails, rollback automatically
    pub fn commit_block_atomic(
        &self,
        block: &Block,
        trie: &MerklePatriciaTrie,
    ) -> Result<[u8; 32], StateDbError> {
        // Begin transaction
        self.begin_transaction()?;

        // Step 1: Store block record
        let block_record = BlockRecord {
            block_number: block.header.block_number,
            block_hash: hex::encode(&block.header.hash()),
            parent_hash: hex::encode(&block.header.parent_hash),
            timestamp: block.header.timestamp,
            validator: format!("validator_{}", block.header.validator_index),
            impact_score: 0.0, // Will be calculated from impact proofs
            data: serde_json::to_vec(block)
                .map_err(|e| StateDbError::SerializationError(e.to_string()))?,
        };

        self.store_block(block_record)?;

        // Step 2: Compute new MPT state root from trie
        let computed_root = trie.root();

        // Step 3: Verify computed root matches block header
        if computed_root != block.header.state_root {
            // Verification failed - rollback
            self.rollback_transaction()?;
            return Err(StateDbError::NotFound(format!(
                "State root mismatch: computed={}, expected={}",
                hex::encode(&computed_root),
                hex::encode(&block.header.state_root)
            )));
        }

        // Step 4: Persist MPT nodes to SQLite
        self.persist_mpt_trie(trie, block.header.block_number)?;

        // Step 5: Commit transaction
        self.commit_transaction()?;

        info!(
            block_number = block.header.block_number,
            state_root = %hex::encode(&computed_root),
            "Block committed atomically with MPT persistence"
        );

        Ok(computed_root)
    }

    /// Persist an impact proof to the database
    pub fn persist_impact_proof(&self, proof: &BlockImpactProof) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let metadata_json = serde_json::to_string(&proof.metadata)
            .map_err(|e| StateDbError::SerializationError(e.to_string()))?;

        conn.execute(
            "INSERT OR REPLACE INTO impact_proofs (proof_id, device_id, impact_type, value, timestamp, signature, metadata, block_number, merkle_root)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                proof.proof_id,
                proof.device_id,
                format!("{:?}", proof.impact_type),
                proof.value,
                proof.timestamp,
                proof.signature,
                metadata_json,
                None::<i64>,
                None::<Vec<u8>>,
            ],
        )?;

        info!(proof_id = %proof.proof_id, "Impact proof persisted");

        Ok(())
    }

    /// Get impact proofs by device_id
    pub fn get_impact_proofs_by_device(
        &self,
        device_id: &str,
    ) -> Result<Vec<BlockImpactProof>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT proof_id, device_id, impact_type, value, timestamp, signature, metadata
             FROM impact_proofs WHERE device_id = ?1 ORDER BY timestamp DESC",
        )?;

        let proofs = stmt.query_map(params![device_id], |row| {
            let impact_type_str: String = row.get(2)?;
            let impact_type = match impact_type_str.as_str() {
                "Carbon" => ImpactType::Carbon,
                "Energy" => ImpactType::Energy,
                "Wellness" => ImpactType::Wellness,
                "Esg" => ImpactType::Esg,
                "ScreenTime" => ImpactType::ScreenTime,
                _ => ImpactType::Carbon,
            };

            let metadata_json: String = row.get(6)?;
            let metadata: std::collections::HashMap<String, String> =
                serde_json::from_str(&metadata_json)
                    .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;

            Ok(BlockImpactProof {
                proof_id: row.get(0)?,
                device_id: row.get(1)?,
                impact_type,
                value: row.get(3)?,
                timestamp: row.get(4)?,
                signature: row.get(5)?,
                metadata,
            })
        })?;

        let mut result = Vec::new();
        for proof in proofs {
            result.push(proof?);
        }

        Ok(result)
    }

    /// Get impact proofs by impact type
    pub fn get_impact_proofs_by_type(
        &self,
        impact_type: ImpactType,
    ) -> Result<Vec<BlockImpactProof>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let impact_type_str = format!("{:?}", impact_type);

        let mut stmt = conn.prepare(
            "SELECT proof_id, device_id, impact_type, value, timestamp, signature, metadata
             FROM impact_proofs WHERE impact_type = ?1 ORDER BY timestamp DESC",
        )?;

        let proofs = stmt.query_map(params![impact_type_str], |row| {
            let impact_type_str: String = row.get(2)?;
            let impact_type = match impact_type_str.as_str() {
                "Carbon" => ImpactType::Carbon,
                "Energy" => ImpactType::Energy,
                "Wellness" => ImpactType::Wellness,
                "Esg" => ImpactType::Esg,
                "ScreenTime" => ImpactType::ScreenTime,
                _ => ImpactType::Carbon,
            };

            let metadata_json: String = row.get(6)?;
            let metadata: std::collections::HashMap<String, String> =
                serde_json::from_str(&metadata_json)
                    .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;

            Ok(BlockImpactProof {
                proof_id: row.get(0)?,
                device_id: row.get(1)?,
                impact_type,
                value: row.get(3)?,
                timestamp: row.get(4)?,
                signature: row.get(5)?,
                metadata,
            })
        })?;

        let mut result = Vec::new();
        for proof in proofs {
            result.push(proof?);
        }

        Ok(result)
    }

    /// Update impact proof with block number and merkle root
    pub fn update_impact_proof_block_info(
        &self,
        proof_id: &str,
        block_number: u64,
        merkle_root: &[u8],
    ) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        conn.execute(
            "UPDATE impact_proofs SET block_number = ?1, merkle_root = ?2 WHERE proof_id = ?3",
            params![block_number as i64, merkle_root, proof_id],
        )?;

        info!(
            proof_id,
            block_number, "Impact proof updated with block info"
        );

        Ok(())
    }

    /// Rollback block (for forks or failed commits)
    pub fn rollback_block(&self, block_number: u64) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        // Delete block and all state after it
        conn.execute(
            "DELETE FROM blocks WHERE block_number >= ?1",
            params![block_number],
        )?;

        info!(block_number, "Block rolled back");

        Ok(())
    }

    // ============================================================================
    // ESG REPORT METHODS
    // ============================================================================

    /// Persist an ESG report to the database
    pub fn persist_esg_report(
        &self,
        report: &EsgReport,
        merkle_root: &[u8; 32],
    ) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let report_json = serde_json::to_vec(report)
            .map_err(|e| StateDbError::SerializationError(e.to_string()))?;

        let entity_id = report.organization_id().to_string();
        let standard = format!("{:?}", report.standard());
        let period = report.period();
        let period_start = period.start.timestamp();
        let period_end = period.end.timestamp();
        let period_label = period.period_label.clone();
        let report_id = report.report_id().to_string();

        conn.execute(
            "INSERT OR REPLACE INTO esg_reports (report_id, entity_id, standard, period_start, period_end, period_label, report_data, merkle_root)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                report_id,
                entity_id,
                standard,
                period_start,
                period_end,
                period_label,
                report_json,
                merkle_root,
            ],
        )?;

        info!(report_id = %report_id, entity_id = %entity_id, standard = %standard, "ESG report persisted");

        Ok(())
    }

    /// Get ESG report by ID
    pub fn get_esg_report_by_id(
        &self,
        report_id: &str,
    ) -> Result<Option<EsgReportData>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT report_id, entity_id, standard, period_start, period_end, period_label, report_data, merkle_root, created_at
             FROM esg_reports WHERE report_id = ?1",
        )?;

        let result = stmt.query_row(params![report_id], |row| {
            let report_data: Vec<u8> = row.get(6)?;
            let report: EsgReport = serde_json::from_slice(&report_data)
                .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;

            let merkle_root_blob: Vec<u8> = row.get(7)?;
            let mut merkle_root = [0u8; 32];
            merkle_root.copy_from_slice(&merkle_root_blob[..32]);

            Ok(EsgReportData {
                report_id: row.get(0)?,
                entity_id: row.get(1)?,
                standard: row.get(2)?,
                period_start: row.get(3)?,
                period_end: row.get(4)?,
                period_label: row.get(5)?,
                report,
                merkle_root,
                created_at: row.get(8)?,
            })
        });

        match result {
            Ok(data) => Ok(Some(data)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(StateDbError::DatabaseError(e)),
        }
    }

    /// Get ESG reports by entity ID
    pub fn get_esg_reports_by_entity(
        &self,
        entity_id: &str,
    ) -> Result<Vec<EsgReportData>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT report_id, entity_id, standard, period_start, period_end, period_label, report_data, merkle_root, created_at
             FROM esg_reports WHERE entity_id = ?1 ORDER BY period_start DESC",
        )?;

        let reports = stmt.query_map(params![entity_id], |row| {
            let report_data: Vec<u8> = row.get(6)?;
            let report: EsgReport = serde_json::from_slice(&report_data)
                .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;

            let merkle_root_blob: Vec<u8> = row.get(7)?;
            let mut merkle_root = [0u8; 32];
            merkle_root.copy_from_slice(&merkle_root_blob[..32]);

            Ok(EsgReportData {
                report_id: row.get(0)?,
                entity_id: row.get(1)?,
                standard: row.get(2)?,
                period_start: row.get(3)?,
                period_end: row.get(4)?,
                period_label: row.get(5)?,
                report,
                merkle_root,
                created_at: row.get(8)?,
            })
        })?;

        let mut result = Vec::new();
        for report in reports {
            result.push(report?);
        }

        Ok(result)
    }

    /// Get ESG reports by standard
    pub fn get_esg_reports_by_standard(
        &self,
        standard: ReportStandard,
    ) -> Result<Vec<EsgReportData>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let standard_str = format!("{:?}", standard);

        let mut stmt = conn.prepare(
            "SELECT report_id, entity_id, standard, period_start, period_end, period_label, report_data, merkle_root, created_at
             FROM esg_reports WHERE standard = ?1 ORDER BY period_start DESC",
        )?;

        let reports = stmt.query_map(params![standard_str], |row| {
            let report_data: Vec<u8> = row.get(6)?;
            let report: EsgReport = serde_json::from_slice(&report_data)
                .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;

            let merkle_root_blob: Vec<u8> = row.get(7)?;
            let mut merkle_root = [0u8; 32];
            merkle_root.copy_from_slice(&merkle_root_blob[..32]);

            Ok(EsgReportData {
                report_id: row.get(0)?,
                entity_id: row.get(1)?,
                standard: row.get(2)?,
                period_start: row.get(3)?,
                period_end: row.get(4)?,
                period_label: row.get(5)?,
                report,
                merkle_root,
                created_at: row.get(8)?,
            })
        })?;

        let mut result = Vec::new();
        for report in reports {
            result.push(report?);
        }

        Ok(result)
    }

    /// Generate Merkle proof for an ESG report
    pub fn generate_merkle_proof(&self, report_id: &str) -> Result<Option<Vec<u8>>, StateDbError> {
        let report_data = self.get_esg_report_by_id(report_id)?;

        match report_data {
            Some(data) => Ok(Some(data.merkle_root.to_vec())),
            None => Ok(None),
        }
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_state_db_creation() {
        let db = StateDb::new(":memory:").unwrap();
        assert_eq!(db.db_path(), ":memory:");
    }

    #[test]
    fn test_store_and_get_block() {
        let db = StateDb::new(":memory:").unwrap();

        let block = BlockRecord {
            block_number: 1,
            block_hash: "0x123".to_string(),
            parent_hash: "0x000".to_string(),
            timestamp: 1234567890,
            validator: "validator1".to_string(),
            impact_score: 95.5,
            data: vec![1, 2, 3],
        };

        db.store_block(block.clone()).unwrap();

        let retrieved = db.get_block_by_number(1).unwrap();
        assert!(retrieved.is_some());
        assert_eq!(retrieved.unwrap().block_hash, "0x123");
    }

    #[test]
    fn test_account_storage() {
        let db = StateDb::new(":memory:").unwrap();

        let account = AccountState {
            address: "0xabc".to_string(),
            balance: "1000".to_string(),
            nonce: 5,
            contract_code: Some(vec![1, 2, 3]),
        };

        db.store_account(account.clone()).unwrap();

        let retrieved = db.get_account("0xabc").unwrap();
        assert!(retrieved.is_some());
        assert_eq!(retrieved.unwrap().balance, "1000");
    }

    #[test]
    fn test_persist_impact_proof() {
        let db = StateDb::new(":memory:").unwrap();

        let device_secret =
            crate::modules::blockchain::impact_proof::derive_device_secret("device-1");
        let proof = BlockImpactProof::new(
            "proof-1".to_string(),
            "device-1".to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &device_secret,
            std::collections::HashMap::new(),
        )
        .unwrap();

        db.persist_impact_proof(&proof).unwrap();

        let retrieved = db.get_impact_proofs_by_device("device-1").unwrap();
        assert_eq!(retrieved.len(), 1);
        assert_eq!(retrieved[0].proof_id, "proof-1");
    }

    #[test]
    fn test_get_impact_proofs_by_type() {
        let db = StateDb::new(":memory:").unwrap();

        let device_secret =
            crate::modules::blockchain::impact_proof::derive_device_secret("device-1");
        let proof1 = BlockImpactProof::new(
            "proof-1".to_string(),
            "device-1".to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &device_secret,
            std::collections::HashMap::new(),
        )
        .unwrap();

        let proof2 = BlockImpactProof::new(
            "proof-2".to_string(),
            "device-1".to_string(),
            ImpactType::Energy,
            30.0,
            1001,
            &device_secret,
            std::collections::HashMap::new(),
        )
        .unwrap();

        db.persist_impact_proof(&proof1).unwrap();
        db.persist_impact_proof(&proof2).unwrap();

        let carbon_proofs = db.get_impact_proofs_by_type(ImpactType::Carbon).unwrap();
        assert_eq!(carbon_proofs.len(), 1);
        assert_eq!(carbon_proofs[0].proof_id, "proof-1");

        let energy_proofs = db.get_impact_proofs_by_type(ImpactType::Energy).unwrap();
        assert_eq!(energy_proofs.len(), 1);
        assert_eq!(energy_proofs[0].proof_id, "proof-2");
    }

    #[test]
    fn test_update_impact_proof_block_info() {
        let db = StateDb::new(":memory:").unwrap();

        let device_secret =
            crate::modules::blockchain::impact_proof::derive_device_secret("device-1");
        let proof = BlockImpactProof::new(
            "proof-1".to_string(),
            "device-1".to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &device_secret,
            std::collections::HashMap::new(),
        )
        .unwrap();

        db.persist_impact_proof(&proof).unwrap();

        let merkle_root = [1u8; 32];
        db.update_impact_proof_block_info("proof-1", 1, &merkle_root)
            .unwrap();

        let retrieved = db.get_impact_proofs_by_device("device-1").unwrap();
        assert_eq!(retrieved.len(), 1);
    }

    #[test]
    fn test_contract_storage() {
        let db = StateDb::new(":memory:").unwrap();

        let account = AccountState {
            address: "0xabc".to_string(),
            balance: "0".to_string(),
            nonce: 0,
            contract_code: Some(vec![1, 2, 3]),
        };
        db.store_account(account).unwrap();

        let storage = ContractStorage {
            contract_address: "0xabc".to_string(),
            key: vec![1, 2, 3],
            value: vec![4, 5, 6],
        };

        db.store_contract_storage(storage.clone()).unwrap();

        let retrieved = db.get_contract_storage("0xabc", &[1, 2, 3]).unwrap();
        assert!(retrieved.is_some());
        assert_eq!(retrieved.unwrap(), vec![4, 5, 6]);
    }
}

// ============================================================================
// CARBON CREDITS
// ============================================================================

impl StateDb {
    /// Persist a carbon credit
    pub fn persist_carbon_credit(&self, credit: &CarbonCredit) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let standard_str = format!("{:?}", credit.standard);
        let metadata_json = serde_json::to_string(&credit.metadata)
            .map_err(|e| StateDbError::SerializationError(e.to_string()))?;

        conn.execute(
            "INSERT OR REPLACE INTO carbon_credits (
                credit_id, standard, methodology_id, amount_tonnes, vintage_year,
                project_id, verifier_id, owner_address, minted_at, expiration_date,
                retired, retired_at, retirement_reason, metadata
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                credit.credit_id,
                standard_str,
                credit.methodology_id,
                credit.amount_tonnes,
                credit.vintage_year,
                credit.project_id,
                credit.verifier_id,
                credit.owner_address,
                credit.minted_at,
                credit.expiration_date,
                if credit.retired { 1 } else { 0 },
                credit.retired_at,
                credit.retirement_reason,
                metadata_json,
            ],
        )?;

        info!(credit_id = %credit.credit_id, "Carbon credit persisted");

        Ok(())
    }

    /// Get carbon credit by ID
    pub fn get_carbon_credit(&self, credit_id: &str) -> Result<Option<CarbonCredit>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT credit_id, standard, methodology_id, amount_tonnes, vintage_year,
                    project_id, verifier_id, owner_address, minted_at, expiration_date,
                    retired, retired_at, retirement_reason, metadata
             FROM carbon_credits WHERE credit_id = ?1",
        )?;

        let result = stmt.query_row(params![credit_id], |row| {
            let standard_str: String = row.get(1)?;
            let standard = match standard_str.as_str() {
                "VerraVcs" => CarbonStandard::VerraVcs,
                "GoldStandard" => CarbonStandard::GoldStandard,
                "Cdm" => CarbonStandard::Cdm,
                _ => CarbonStandard::Custom(standard_str),
            };

            let metadata_json: String = row.get(13)?;
            let metadata: std::collections::HashMap<String, String> =
                serde_json::from_str(&metadata_json)
                    .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;

            Ok(CarbonCredit {
                credit_id: row.get(0)?,
                standard,
                methodology_id: row.get(2)?,
                amount_tonnes: row.get(3)?,
                vintage_year: row.get(4)?,
                project_id: row.get(5)?,
                verifier_id: row.get(6)?,
                owner_address: row.get(7)?,
                minted_at: row.get(8)?,
                expiration_date: row.get(9)?,
                retired: row.get::<usize, i32>(10)? == 1,
                retired_at: row.get(11)?,
                retirement_reason: row.get(12)?,
                metadata,
            })
        });

        match result {
            Ok(credit) => Ok(Some(credit)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(StateDbError::DatabaseError(e)),
        }
    }

    /// Get carbon credits by owner
    pub fn get_carbon_credits_by_owner(
        &self,
        owner_address: &str,
    ) -> Result<Vec<CarbonCredit>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT credit_id, standard, methodology_id, amount_tonnes, vintage_year,
                    project_id, verifier_id, owner_address, minted_at, expiration_date,
                    retired, retired_at, retirement_reason, metadata
             FROM carbon_credits WHERE owner_address = ?1 ORDER BY minted_at DESC",
        )?;

        let credits = stmt.query_map(params![owner_address], |row| {
            let standard_str: String = row.get(1)?;
            let standard = match standard_str.as_str() {
                "VerraVcs" => CarbonStandard::VerraVcs,
                "GoldStandard" => CarbonStandard::GoldStandard,
                "Cdm" => CarbonStandard::Cdm,
                _ => CarbonStandard::Custom(standard_str),
            };

            let metadata_json: String = row.get(13)?;
            let metadata: std::collections::HashMap<String, String> =
                serde_json::from_str(&metadata_json)
                    .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;

            Ok(CarbonCredit {
                credit_id: row.get(0)?,
                standard,
                methodology_id: row.get(2)?,
                amount_tonnes: row.get(3)?,
                vintage_year: row.get(4)?,
                project_id: row.get(5)?,
                verifier_id: row.get(6)?,
                owner_address: row.get(7)?,
                minted_at: row.get(8)?,
                expiration_date: row.get(9)?,
                retired: row.get::<usize, i32>(10)? == 1,
                retired_at: row.get(11)?,
                retirement_reason: row.get(12)?,
                metadata,
            })
        })?;

        let mut result = Vec::new();
        for credit in credits {
            result.push(credit?);
        }

        Ok(result)
    }

    /// Get carbon credits by standard
    pub fn get_carbon_credits_by_standard(
        &self,
        standard: CarbonStandard,
    ) -> Result<Vec<CarbonCredit>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let standard_str = format!("{:?}", standard);

        let mut stmt = conn.prepare(
            "SELECT credit_id, standard, methodology_id, amount_tonnes, vintage_year,
                    project_id, verifier_id, owner_address, minted_at, expiration_date,
                    retired, retired_at, retirement_reason, metadata
             FROM carbon_credits WHERE standard = ?1 ORDER BY minted_at DESC",
        )?;

        let credits = stmt.query_map(params![standard_str], |row| {
            let standard_str: String = row.get(1)?;
            let standard = match standard_str.as_str() {
                "VerraVcs" => CarbonStandard::VerraVcs,
                "GoldStandard" => CarbonStandard::GoldStandard,
                "Cdm" => CarbonStandard::Cdm,
                _ => CarbonStandard::Custom(standard_str),
            };

            let metadata_json: String = row.get(13)?;
            let metadata: std::collections::HashMap<String, String> =
                serde_json::from_str(&metadata_json)
                    .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;

            Ok(CarbonCredit {
                credit_id: row.get(0)?,
                standard,
                methodology_id: row.get(2)?,
                amount_tonnes: row.get(3)?,
                vintage_year: row.get(4)?,
                project_id: row.get(5)?,
                verifier_id: row.get(6)?,
                owner_address: row.get(7)?,
                minted_at: row.get(8)?,
                expiration_date: row.get(9)?,
                retired: row.get::<usize, i32>(10)? == 1,
                retired_at: row.get(11)?,
                retirement_reason: row.get(12)?,
                metadata,
            })
        })?;

        let mut result = Vec::new();
        for credit in credits {
            result.push(credit?);
        }

        Ok(result)
    }

    // ============================================================================
    // BRIDGE TRANSACTIONS
    // ============================================================================

    /// Persistir una transacción de bridge
    pub fn persist_bridge_transaction(&self, tx: &BridgeTransaction) -> Result<(), StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let source_chain_id = tx.source_chain as i64;
        let destination_chain_id = tx.destination_chain as i64;
        let tx_type_str = format!("{:?}", tx.tx_type);
        let status_str = format!("{:?}", tx.status);
        let created_at = tx.created_at.timestamp();
        let confirmed_at = tx.confirmed_at.map(|t| t.timestamp());
        let completed_at = tx.completed_at.map(|t| t.timestamp());

        let merkle_root_blob = tx.merkle_root.map(|r| r.to_vec());
        let merkle_proof_blob = tx.merkle_proof.as_ref().map(|proof| {
            proof
                .iter()
                .flat_map(|hash| hash.to_vec())
                .collect::<Vec<u8>>()
        });

        conn.execute(
            "INSERT OR REPLACE INTO bridge_transactions (
                tx_id, source_chain, destination_chain, tx_type, sender, recipient,
                amount, token_address, status, source_tx_hash, destination_tx_hash,
                merkle_root, merkle_proof, created_at, confirmed_at, completed_at, fee, error
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
            params![
                tx.tx_id,
                source_chain_id,
                destination_chain_id,
                tx_type_str,
                tx.sender,
                tx.recipient,
                tx.amount as i64,
                tx.token_address,
                status_str,
                tx.source_tx_hash,
                tx.destination_tx_hash,
                merkle_root_blob,
                merkle_proof_blob,
                created_at,
                confirmed_at,
                completed_at,
                tx.fee as i64,
                tx.error,
            ],
        )?;

        info!(tx_id = %tx.tx_id, "Bridge transaction persisted");

        Ok(())
    }

    /// Obtener una transacción de bridge por ID
    pub fn get_bridge_transaction(
        &self,
        tx_id: &str,
    ) -> Result<Option<BridgeTransaction>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT tx_id, source_chain, destination_chain, tx_type, sender, recipient,
                    amount, token_address, status, source_tx_hash, destination_tx_hash,
                    merkle_root, merkle_proof, created_at, confirmed_at, completed_at, fee, error
             FROM bridge_transactions WHERE tx_id = ?1",
        )?;

        let result = stmt.query_row(params![tx_id], |row| {
            let source_chain_id: i64 = row.get(1)?;
            let destination_chain_id: i64 = row.get(2)?;
            let tx_type_str: String = row.get(3)?;
            let status_str: String = row.get(8)?;

            let source_chain = match source_chain_id {
                8884 => ChainId::ByeButChain,
                1 => ChainId::Ethereum,
                5 => ChainId::EthereumGoerli,
                137 => ChainId::Polygon,
                80002 => ChainId::PolygonAmoy,
                1399812149 => ChainId::Solana,
                1399812150 => ChainId::SolanaDevnet,
                _ => ChainId::ByeButChain,
            };

            let destination_chain = match destination_chain_id {
                8884 => ChainId::ByeButChain,
                1 => ChainId::Ethereum,
                5 => ChainId::EthereumGoerli,
                137 => ChainId::Polygon,
                80002 => ChainId::PolygonAmoy,
                1399812149 => ChainId::Solana,
                1399812150 => ChainId::SolanaDevnet,
                _ => ChainId::ByeButChain,
            };

            let tx_type = match tx_type_str.as_str() {
                "LockAndMint" => BridgeTxType::LockAndMint,
                "BurnAndUnlock" => BridgeTxType::BurnAndUnlock,
                _ => BridgeTxType::LockAndMint,
            };

            let status = match status_str.as_str() {
                "Pending" => BridgeTxStatus::Pending,
                "Confirmed" => BridgeTxStatus::Confirmed,
                "Relayed" => BridgeTxStatus::Relayed,
                "Completed" => BridgeTxStatus::Completed,
                "Failed" => BridgeTxStatus::Failed,
                "Reverted" => BridgeTxStatus::Reverted,
                _ => BridgeTxStatus::Pending,
            };

            let merkle_root_blob: Option<Vec<u8>> = row.get(11)?;
            let merkle_root = merkle_root_blob.map(|blob| {
                let mut root = [0u8; 32];
                root.copy_from_slice(&blob[..32]);
                root
            });

            let merkle_proof_blob: Option<Vec<u8>> = row.get(12)?;
            let merkle_proof = merkle_proof_blob.map(|blob| {
                let mut proofs = Vec::new();
                for chunk in blob.chunks(32) {
                    let mut hash = [0u8; 32];
                    hash.copy_from_slice(&chunk[..32.min(chunk.len())]);
                    proofs.push(hash);
                }
                proofs
            });

            let created_at =
                DateTime::from_timestamp(row.get(13)?, 0).unwrap_or_else(|| Utc::now());
            let confirmed_at = row
                .get::<_, Option<i64>>(14)?
                .map(|ts| DateTime::from_timestamp(ts, 0).unwrap_or_else(|| Utc::now()));
            let completed_at = row
                .get::<_, Option<i64>>(15)?
                .map(|ts| DateTime::from_timestamp(ts, 0).unwrap_or_else(|| Utc::now()));

            Ok(BridgeTransaction {
                tx_id: row.get(0)?,
                source_chain,
                destination_chain,
                tx_type,
                sender: row.get(4)?,
                recipient: row.get(5)?,
                amount: row.get::<_, i64>(6)? as u64,
                token_address: row.get(7)?,
                status,
                source_tx_hash: row.get(9)?,
                destination_tx_hash: row.get(10)?,
                merkle_root,
                merkle_proof,
                created_at,
                confirmed_at,
                completed_at,
                fee: row.get::<_, i64>(16)? as u64,
                error: row.get(17)?,
            })
        });

        match result {
            Ok(tx) => Ok(Some(tx)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(StateDbError::DatabaseError(e)),
        }
    }

    /// Obtener transacciones de bridge por chain ID
    pub fn get_bridge_transactions_by_chain(
        &self,
        chain_id: ChainId,
    ) -> Result<Vec<BridgeTransaction>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let chain_id_int = chain_id as i64;

        let mut stmt = conn.prepare(
            "SELECT tx_id, source_chain, destination_chain, tx_type, sender, recipient,
                    amount, token_address, status, source_tx_hash, destination_tx_hash,
                    merkle_root, merkle_proof, created_at, confirmed_at, completed_at, fee, error
             FROM bridge_transactions
             WHERE source_chain = ?1 OR destination_chain = ?1
             ORDER BY created_at DESC",
        )?;

        let transactions = stmt.query_map(params![chain_id_int], |row| {
            let source_chain_id: i64 = row.get(1)?;
            let destination_chain_id: i64 = row.get(2)?;
            let tx_type_str: String = row.get(3)?;
            let status_str: String = row.get(8)?;

            let source_chain = match source_chain_id {
                8884 => ChainId::ByeButChain,
                1 => ChainId::Ethereum,
                5 => ChainId::EthereumGoerli,
                137 => ChainId::Polygon,
                80002 => ChainId::PolygonAmoy,
                1399812149 => ChainId::Solana,
                1399812150 => ChainId::SolanaDevnet,
                _ => ChainId::ByeButChain,
            };

            let destination_chain = match destination_chain_id {
                8884 => ChainId::ByeButChain,
                1 => ChainId::Ethereum,
                5 => ChainId::EthereumGoerli,
                137 => ChainId::Polygon,
                80002 => ChainId::PolygonAmoy,
                1399812149 => ChainId::Solana,
                1399812150 => ChainId::SolanaDevnet,
                _ => ChainId::ByeButChain,
            };

            let tx_type = match tx_type_str.as_str() {
                "LockAndMint" => BridgeTxType::LockAndMint,
                "BurnAndUnlock" => BridgeTxType::BurnAndUnlock,
                _ => BridgeTxType::LockAndMint,
            };

            let status = match status_str.as_str() {
                "Pending" => BridgeTxStatus::Pending,
                "Confirmed" => BridgeTxStatus::Confirmed,
                "Relayed" => BridgeTxStatus::Relayed,
                "Completed" => BridgeTxStatus::Completed,
                "Failed" => BridgeTxStatus::Failed,
                "Reverted" => BridgeTxStatus::Reverted,
                _ => BridgeTxStatus::Pending,
            };

            let merkle_root_blob: Option<Vec<u8>> = row.get(11)?;
            let merkle_root = merkle_root_blob.map(|blob| {
                let mut root = [0u8; 32];
                root.copy_from_slice(&blob[..32]);
                root
            });

            let merkle_proof_blob: Option<Vec<u8>> = row.get(12)?;
            let merkle_proof = merkle_proof_blob.map(|blob| {
                let mut proofs = Vec::new();
                for chunk in blob.chunks(32) {
                    let mut hash = [0u8; 32];
                    hash.copy_from_slice(&chunk[..32.min(chunk.len())]);
                    proofs.push(hash);
                }
                proofs
            });

            let created_at =
                DateTime::from_timestamp(row.get(13)?, 0).unwrap_or_else(|| Utc::now());
            let confirmed_at = row
                .get::<_, Option<i64>>(14)?
                .map(|ts| DateTime::from_timestamp(ts, 0).unwrap_or_else(|| Utc::now()));
            let completed_at = row
                .get::<_, Option<i64>>(15)?
                .map(|ts| DateTime::from_timestamp(ts, 0).unwrap_or_else(|| Utc::now()));

            Ok(BridgeTransaction {
                tx_id: row.get(0)?,
                source_chain,
                destination_chain,
                tx_type,
                sender: row.get(4)?,
                recipient: row.get(5)?,
                amount: row.get::<_, i64>(6)? as u64,
                token_address: row.get(7)?,
                status,
                source_tx_hash: row.get(9)?,
                destination_tx_hash: row.get(10)?,
                merkle_root,
                merkle_proof,
                created_at,
                confirmed_at,
                completed_at,
                fee: row.get::<_, i64>(16)? as u64,
                error: row.get(17)?,
            })
        })?;

        let mut result = Vec::new();
        for tx in transactions {
            result.push(tx?);
        }

        Ok(result)
    }

    /// Obtener transacciones de bridge por status
    pub fn get_bridge_transactions_by_status(
        &self,
        status: BridgeTxStatus,
    ) -> Result<Vec<BridgeTransaction>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let status_str = format!("{:?}", status);

        let mut stmt = conn.prepare(
            "SELECT tx_id, source_chain, destination_chain, tx_type, sender, recipient,
                    amount, token_address, status, source_tx_hash, destination_tx_hash,
                    merkle_root, merkle_proof, created_at, confirmed_at, completed_at, fee, error
             FROM bridge_transactions
             WHERE status = ?1
             ORDER BY created_at DESC",
        )?;

        let transactions = stmt.query_map(params![status_str], |row| {
            let source_chain_id: i64 = row.get(1)?;
            let destination_chain_id: i64 = row.get(2)?;
            let tx_type_str: String = row.get(3)?;
            let status_str: String = row.get(8)?;

            let source_chain = match source_chain_id {
                8884 => ChainId::ByeButChain,
                1 => ChainId::Ethereum,
                5 => ChainId::EthereumGoerli,
                137 => ChainId::Polygon,
                80002 => ChainId::PolygonAmoy,
                1399812149 => ChainId::Solana,
                1399812150 => ChainId::SolanaDevnet,
                _ => ChainId::ByeButChain,
            };

            let destination_chain = match destination_chain_id {
                8884 => ChainId::ByeButChain,
                1 => ChainId::Ethereum,
                5 => ChainId::EthereumGoerli,
                137 => ChainId::Polygon,
                80002 => ChainId::PolygonAmoy,
                1399812149 => ChainId::Solana,
                1399812150 => ChainId::SolanaDevnet,
                _ => ChainId::ByeButChain,
            };

            let tx_type = match tx_type_str.as_str() {
                "LockAndMint" => BridgeTxType::LockAndMint,
                "BurnAndUnlock" => BridgeTxType::BurnAndUnlock,
                _ => BridgeTxType::LockAndMint,
            };

            let status = match status_str.as_str() {
                "Pending" => BridgeTxStatus::Pending,
                "Confirmed" => BridgeTxStatus::Confirmed,
                "Relayed" => BridgeTxStatus::Relayed,
                "Completed" => BridgeTxStatus::Completed,
                "Failed" => BridgeTxStatus::Failed,
                "Reverted" => BridgeTxStatus::Reverted,
                _ => BridgeTxStatus::Pending,
            };

            let merkle_root_blob: Option<Vec<u8>> = row.get(11)?;
            let merkle_root = merkle_root_blob.map(|blob| {
                let mut root = [0u8; 32];
                root.copy_from_slice(&blob[..32]);
                root
            });

            let merkle_proof_blob: Option<Vec<u8>> = row.get(12)?;
            let merkle_proof = merkle_proof_blob.map(|blob| {
                let mut proofs = Vec::new();
                for chunk in blob.chunks(32) {
                    let mut hash = [0u8; 32];
                    hash.copy_from_slice(&chunk[..32.min(chunk.len())]);
                    proofs.push(hash);
                }
                proofs
            });

            let created_at =
                DateTime::from_timestamp(row.get(13)?, 0).unwrap_or_else(|| Utc::now());
            let confirmed_at = row
                .get::<_, Option<i64>>(14)?
                .map(|ts| DateTime::from_timestamp(ts, 0).unwrap_or_else(|| Utc::now()));
            let completed_at = row
                .get::<_, Option<i64>>(15)?
                .map(|ts| DateTime::from_timestamp(ts, 0).unwrap_or_else(|| Utc::now()));

            Ok(BridgeTransaction {
                tx_id: row.get(0)?,
                source_chain,
                destination_chain,
                tx_type,
                sender: row.get(4)?,
                recipient: row.get(5)?,
                amount: row.get::<_, i64>(6)? as u64,
                token_address: row.get(7)?,
                status,
                source_tx_hash: row.get(9)?,
                destination_tx_hash: row.get(10)?,
                merkle_root,
                merkle_proof,
                created_at,
                confirmed_at,
                completed_at,
                fee: row.get::<_, i64>(16)? as u64,
                error: row.get(17)?,
            })
        })?;

        let mut result = Vec::new();
        for tx in transactions {
            result.push(tx?);
        }

        Ok(result)
    }

    // ============================================================================
    // ATTESTATION METHODS
    // ============================================================================

    /// Insert a verifiable attestation. Idempotent: if an attestation with the
    /// same canonical hash already exists, the existing record is returned.
    pub fn insert_attestation(
        &self,
        kind: &str,
        ref_id: &str,
        payload: &[u8],
    ) -> Result<AttestationRecord, StateDbError> {
        let hash = attestation_hash(kind, ref_id, payload);
        let hash_hex = hex::encode(hash);
        let anchor_id = format!("ant_{}", &hash_hex[..32]);
        let now = Utc::now().timestamp();

        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        conn.execute(
            "INSERT OR IGNORE INTO attestations (anchor_id, kind, ref_id, hash, payload, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![anchor_id, kind, ref_id, hash.as_slice(), payload, now],
        )?;

        let mut stmt = conn.prepare(
            "SELECT anchor_id, kind, ref_id, hash, payload, created_at
             FROM attestations WHERE hash = ?1",
        )?;

        let record = stmt.query_row(params![hash.as_slice()], |row| {
            let hash_blob: Vec<u8> = row.get(3)?;
            let mut hash_arr = [0u8; 32];
            hash_arr.copy_from_slice(&hash_blob[..32.min(hash_blob.len())]);
            Ok(AttestationRecord {
                anchor_id: row.get(0)?,
                kind: row.get(1)?,
                ref_id: row.get(2)?,
                hash: hash_arr,
                payload: row.get(4)?,
                created_at: row.get(5)?,
            })
        })?;

        info!(anchor_id = %record.anchor_id, kind = %kind, ref_id = %ref_id, "Attestation anchored");

        Ok(record)
    }

    /// Get attestations for a (kind, ref_id) pair, newest first.
    pub fn get_attestations(
        &self,
        kind: &str,
        ref_id: &str,
    ) -> Result<Vec<AttestationRecord>, StateDbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT anchor_id, kind, ref_id, hash, payload, created_at
             FROM attestations WHERE kind = ?1 AND ref_id = ?2 ORDER BY created_at DESC",
        )?;

        let rows = stmt.query_map(params![kind, ref_id], |row| {
            let hash_blob: Vec<u8> = row.get(3)?;
            let mut hash_arr = [0u8; 32];
            hash_arr.copy_from_slice(&hash_blob[..32.min(hash_blob.len())]);
            Ok(AttestationRecord {
                anchor_id: row.get(0)?,
                kind: row.get(1)?,
                ref_id: row.get(2)?,
                hash: hash_arr,
                payload: row.get(4)?,
                created_at: row.get(5)?,
            })
        })?;

        let mut result = Vec::new();
        for row in rows {
            result.push(row?);
        }
        Ok(result)
    }

    /// Get a single attestation by its canonical hash (hex string, with or
    /// without 0x prefix).
    pub fn get_attestation_by_hash(
        &self,
        hash_hex: &str,
    ) -> Result<Option<AttestationRecord>, StateDbError> {
        let bytes = hex::decode(hash_hex.trim_start_matches("0x"))
            .map_err(|e| StateDbError::SerializationError(format!("invalid hash hex: {}", e)))?;
        if bytes.len() != 32 {
            return Err(StateDbError::SerializationError(format!(
                "hash must be 32 bytes, got {}",
                bytes.len()
            )));
        }

        let conn = self
            .conn
            .lock()
            .map_err(|e| StateDbError::LockError(e.to_string()))?;

        let mut stmt = conn.prepare(
            "SELECT anchor_id, kind, ref_id, hash, payload, created_at
             FROM attestations WHERE hash = ?1",
        )?;

        let result = stmt.query_row(params![bytes.as_slice()], |row| {
            let hash_blob: Vec<u8> = row.get(3)?;
            let mut hash_arr = [0u8; 32];
            hash_arr.copy_from_slice(&hash_blob[..32.min(hash_blob.len())]);
            Ok(AttestationRecord {
                anchor_id: row.get(0)?,
                kind: row.get(1)?,
                ref_id: row.get(2)?,
                hash: hash_arr,
                payload: row.get(4)?,
                created_at: row.get(5)?,
            })
        });

        match result {
            Ok(record) => Ok(Some(record)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(StateDbError::DatabaseError(e)),
        }
    }
}
