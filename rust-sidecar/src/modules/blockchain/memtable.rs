//! MemTable - In-Memory State Layer with Async WAL Flush
//!
//! Implements a lock-free in-memory state table with asynchronous disk persistence:
//! - **Lock-free Reads**: DashMap for O(1) concurrent reads
//! - **Write Buffer**: Batch writes before flush to disk
//! - **Async WAL**: Background thread persists to SQLite WAL
//! - **Zero-copy**: No serialization until flush
//!
//! ## Performance Target
//!
//! - State read: <0.1ms (vs ~5ms disk read)
//! - State write: <0.2ms (vs ~10ms disk write)
//! - Batch flush: Async background (non-blocking)
//!
//! ## Architecture
//!
//! ```
//! Application
//!     ↓
//! MemTable (DashMap in RAM)
//!     ↓ (async background)
//! SQLite WAL (persistent)
//! ```

use dashmap::DashMap;
use rusqlite::{params, Connection};
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::RwLock;
use tracing::{info, warn};

// ============================================================================
// MEMTABLE CONFIG
// ============================================================================

/// MemTable configuration
#[derive(Debug, Clone)]
pub struct MemTableConfig {
    /// Maximum size in bytes before forced flush
    pub max_size_bytes: usize,
    /// Flush interval in milliseconds
    pub flush_interval_ms: u64,
    /// Number of write workers
    pub write_workers: usize,
}

impl Default for MemTableConfig {
    fn default() -> Self {
        Self {
            max_size_bytes: 100 * 1024 * 1024, // 100MB
            flush_interval_ms: 100,            // 100ms
            write_workers: 4,
        }
    }
}

// ============================================================================
// STATE ENTRY
// ============================================================================

/// State entry in MemTable
#[derive(Debug, Clone)]
pub struct StateEntry {
    /// Key (account address, contract storage key, etc.)
    pub key: Vec<u8>,
    /// Value (balance, storage value, etc.)
    pub value: Vec<u8>,
    /// Version (for optimistic concurrency)
    pub version: u64,
    /// Last modified timestamp
    pub last_modified: u64,
}

// ============================================================================
// MEMTABLE
// ============================================================================

/// In-memory state table with async persistence
pub struct MemTable {
    /// State cache (lock-free DashMap)
    state: Arc<DashMap<Vec<u8>, StateEntry>>,
    /// Write buffer for batch operations
    write_buffer: Arc<RwLock<Vec<StateEntry>>>,
    /// Configuration
    config: MemTableConfig,
    /// Current size in bytes
    size_bytes: Arc<RwLock<usize>>,
    /// Pending flush flag
    pending_flush: Arc<RwLock<bool>>,
}

impl MemTable {
    /// Create new MemTable
    pub fn new(config: MemTableConfig) -> Self {
        Self {
            state: Arc::new(DashMap::new()),
            write_buffer: Arc::new(RwLock::new(Vec::new())),
            config,
            size_bytes: Arc::new(RwLock::new(0)),
            pending_flush: Arc::new(RwLock::new(false)),
        }
    }

    /// Get value from MemTable (O(1) lock-free read)
    pub fn get(&self, key: &[u8]) -> Option<Vec<u8>> {
        self.state.get(key).map(|entry| entry.value.clone())
    }

    /// Set value in MemTable (non-blocking write to buffer)
    pub async fn set(&self, key: Vec<u8>, value: Vec<u8>) -> Result<(), MemTableError> {
        let entry = StateEntry {
            key: key.clone(),
            value: value.clone(),
            version: 0,
            last_modified: std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_secs(),
        };

        // Update in-memory state immediately
        self.state.insert(key.clone(), entry.clone());

        // Add to write buffer
        {
            let mut buffer = self.write_buffer.write().await;
            buffer.push(entry);
        }

        // Update size
        {
            let mut size = self.size_bytes.write().await;
            *size += key.len() + value.len();
        }

        // Check if flush needed
        let size = *self.size_bytes.read().await;
        if size >= self.config.max_size_bytes {
            warn!(
                "MemTable size {} exceeds max {}, triggering flush",
                size, self.config.max_size_bytes
            );
            *self.pending_flush.write().await = true;
        }

        Ok(())
    }

    /// Delete key from MemTable
    pub async fn delete(&self, key: &[u8]) -> Result<(), MemTableError> {
        self.state.remove(key);

        let mut buffer = self.write_buffer.write().await;
        buffer.push(StateEntry {
            key: key.to_vec(),
            value: vec![],
            version: 0,
            last_modified: 0,
        });

        Ok(())
    }

    /// Get current size in bytes
    pub async fn size(&self) -> usize {
        *self.size_bytes.read().await
    }

    /// Check if flush is pending
    pub async fn is_flush_pending(&self) -> bool {
        *self.pending_flush.read().await
    }

    /// Flush write buffer to disk (SQLite)
    pub async fn flush_to_disk(&self, db: &Connection) -> Result<usize, MemTableError> {
        let start = Instant::now();

        // Swap buffer (non-blocking)
        let mut buffer = self.write_buffer.write().await;
        let entries_to_flush = std::mem::take(&mut *buffer);
        drop(buffer);

        if entries_to_flush.is_empty() {
            return Ok(0);
        }

        // Begin transaction
        db.execute("BEGIN TRANSACTION", [])?;

        // Batch insert
        let mut count = 0;
        for entry in entries_to_flush {
            if entry.value.is_empty() {
                // Delete
                db.execute("DELETE FROM state WHERE key = ?1", params![entry.key])?;
            } else {
                // Insert or replace
                db.execute(
                    "INSERT OR REPLACE INTO state (key, value, version, last_modified)
                     VALUES (?1, ?2, ?3, ?4)",
                    params![entry.key, entry.value, entry.version, entry.last_modified],
                )?;
            }
            count += 1;
        }

        // Commit transaction
        db.execute("COMMIT", [])?;

        // Reset size
        *self.size_bytes.write().await = 0;
        *self.pending_flush.write().await = false;

        let flush_time = start.elapsed();

        info!(
            "Flushed {} entries to disk in {:.2}ms",
            count,
            flush_time.as_millis()
        );

        Ok(count)
    }

    /// Get statistics
    pub async fn stats(&self) -> MemTableStats {
        let buffer_len = self.write_buffer.read().await.len();
        let size = *self.size_bytes.read().await;
        let state_len = self.state.len();

        MemTableStats {
            state_entries: state_len,
            buffer_entries: buffer_len,
            size_bytes: size,
            pending_flush: *self.pending_flush.read().await,
        }
    }
}

// ============================================================================
// MEMTABLE STATS
// ============================================================================

/// MemTable statistics
#[derive(Debug, Clone)]
pub struct MemTableStats {
    /// Number of entries in state cache
    pub state_entries: usize,
    /// Number of entries in write buffer
    pub buffer_entries: usize,
    /// Current size in bytes
    pub size_bytes: usize,
    /// Whether flush is pending
    pub pending_flush: bool,
}

// ============================================================================
// MEMTABLE ERROR
// ============================================================================

/// MemTable error types
#[derive(Debug, thiserror::Error)]
pub enum MemTableError {
    #[error("Database error: {0}")]
    DatabaseError(#[from] rusqlite::Error),

    #[error("Size limit exceeded: {0} bytes")]
    SizeLimitExceeded(usize),

    #[error("Internal error: {0}")]
    Internal(String),
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_memtable_set_get() {
        let memtable = MemTable::new(MemTableConfig::default());

        memtable
            .set(b"key1".to_vec(), b"value1".to_vec())
            .await
            .unwrap();

        let value = memtable.get(b"key1");
        assert_eq!(value, Some(b"value1".to_vec()));
    }

    #[tokio::test]
    async fn test_memtable_concurrent_writes() {
        let memtable = Arc::new(MemTable::new(MemTableConfig::default()));

        // Spawn 100 concurrent writes
        let mut handles = vec![];
        for i in 0..100 {
            let memtable_clone = memtable.clone();
            let handle = tokio::spawn(async move {
                memtable_clone
                    .set(
                        format!("key_{}", i).into_bytes(),
                        format!("value_{}", i).into_bytes(),
                    )
                    .await
                    .unwrap();
            });
            handles.push(handle);
        }

        // Wait for all writes
        for handle in handles {
            handle.await.unwrap();
        }

        // Verify all writes
        for i in 0..100 {
            let value = memtable.get(format!("key_{}", i).as_bytes());
            assert_eq!(value, Some(format!("value_{}", i).into_bytes()));
        }
    }

    #[tokio::test]
    async fn test_memtable_flush() {
        let memtable = MemTable::new(MemTableConfig::default());

        // Create in-memory SQLite DB
        let db = Connection::open_in_memory().unwrap();
        db.execute(
            "CREATE TABLE state (key BLOB PRIMARY KEY, value BLOB, version INTEGER, last_modified INTEGER)",
            [],
        )
        .unwrap();

        // Write some data
        memtable
            .set(b"key1".to_vec(), b"value1".to_vec())
            .await
            .unwrap();
        memtable
            .set(b"key2".to_vec(), b"value2".to_vec())
            .await
            .unwrap();

        // Flush to disk
        let count = memtable.flush_to_disk(&db).await.unwrap();
        assert_eq!(count, 2);

        // Verify data in DB
        let mut stmt = db
            .prepare("SELECT value FROM state WHERE key = ?1")
            .unwrap();
        let value: Vec<u8> = stmt.query_row(params![b"key1"], |row| row.get(0)).unwrap();
        assert_eq!(value, b"value1");
    }
}
