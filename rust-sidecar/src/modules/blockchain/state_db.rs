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
//! - `consensus_engine.rs`: Persists validator state

use rusqlite::{Connection, params};
use std::path::Path;
use std::sync::Arc;
use tracing::{error, info};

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
// STATE DB
// ============================================================================

/// State DB for persistent blockchain storage
pub struct StateDb {
    conn: Arc<Connection>,
    db_path: String,
}

impl StateDb {
    /// Create or open a state database
    pub fn new<P: AsRef<Path>>(db_path: P) -> Result<Self, StateDbError> {
        let db_path_str = db_path.as_ref().to_str().unwrap().to_string();
        let conn = Connection::open(&db_path_str)?;

        // Enable WAL mode for better concurrency
        conn.execute("PRAGMA journal_mode=WAL", [])?;

        // Enable foreign keys
        conn.execute("PRAGMA foreign_keys=ON", [])?;

        let db = Self {
            conn: Arc::new(conn),
            db_path: db_path_str.clone(),
        };

        // Initialize schema
        db.init_schema()?;

        info!(db_path = db_path_str, "State DB initialized");

        Ok(db)
    }

    /// Initialize database schema
    fn init_schema(&self) -> Result<(), StateDbError> {
        let conn = &self.conn;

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
                balance INTEGER NOT NULL DEFAULT 0,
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

        info!("Database schema initialized");

        Ok(())
    }

    /// Store a block
    pub fn store_block(&self, block: BlockRecord) -> Result<(), StateDbError> {
        let conn = &self.conn;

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
    pub fn get_block_by_number(&self, block_number: u64) -> Result<Option<BlockRecord>, StateDbError> {
        let conn = &self.conn;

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
        let conn = &self.conn;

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
        let conn = &self.conn;

        let mut stmt = conn.prepare("SELECT MAX(block_number) FROM blocks")?;

        let result = stmt.query_row([], |row| row.get::<_, Option<u64>>(0))?;

        Ok(result)
    }

    /// Store account state
    pub fn store_account(&self, account: AccountState) -> Result<(), StateDbError> {
        let conn = &self.conn;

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
        let conn = &self.conn;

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
        let conn = &self.conn;

        conn.execute(
            "INSERT OR REPLACE INTO contract_storage (contract_address, key, value)
             VALUES (?1, ?2, ?3)",
            params![
                storage.contract_address,
                storage.key,
                storage.value,
            ],
        )?;

        Ok(())
    }

    /// Get contract storage value
    pub fn get_contract_storage(
        &self,
        contract_address: &str,
        key: &[u8],
    ) -> Result<Option<Vec<u8>>, StateDbError> {
        let conn = &self.conn;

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

    /// Begin a transaction
    pub fn begin_transaction(&self) -> Result<(), StateDbError> {
        let conn = &self.conn;
        conn.execute("BEGIN TRANSACTION", [])?;
        Ok(())
    }

    /// Commit a transaction
    pub fn commit_transaction(&self) -> Result<(), StateDbError> {
        let conn = &self.conn;
        conn.execute("COMMIT", [])?;
        Ok(())
    }

    /// Rollback a transaction
    pub fn rollback_transaction(&self) -> Result<(), StateDbError> {
        let conn = &self.conn;
        conn.execute("ROLLBACK", [])?;
        Ok(())
    }

    /// Get database path
    pub fn db_path(&self) -> &str {
        &self.db_path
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
    fn test_contract_storage() {
        let db = StateDb::new(":memory:").unwrap();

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
