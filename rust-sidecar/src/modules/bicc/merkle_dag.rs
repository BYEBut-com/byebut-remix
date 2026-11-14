//! Merkle DAG Storage with Real-Time Deduplication
//!
//! Patent Claim #2: Content-addressed storage with real-time deduplication
//! - Chunking data into fixed-size blocks (1MB)
//! - Computing cryptographic hashes (BLAKE3) for each chunk
//! - Storing each unique chunk exactly once using hash as storage identifier
//! - Maintaining a Merkle DAG with root hash identifying entire data objects
//! - Automatically garbage-collecting unreferenced chunks based on reference counting
//! - Supporting both deduplicated and non-deduplicated storage modes

use blake3::Hasher;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};
use tokio::sync::Mutex as AsyncMutex;

/// Chunk manifest for Merkle DAG
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Manifest {
    pub version: u8,
    pub length: u64,
    pub chunks: Vec<ManifestChunk>,
}

/// Chunk reference in manifest
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManifestChunk {
    /// Storage ID (BLAKE3 hash for dedup, unique ID for non-dedup)
    pub storage_id: String,
    /// Content hash (BLAKE3 for integrity verification)
    pub content_hash: String,
}

/// Storage entry with metadata
#[derive(Debug, Clone)]
struct StorageEntry {
    /// Content
    content: Vec<u8>,
    /// Reference count (for garbage collection)
    ref_count: Arc<AsyncMutex<u64>>,
    /// Size in bytes
    size_bytes: usize,
    /// Last access timestamp
    last_accessed: Arc<AsyncMutex<std::time::Instant>>,
}

/// Merkle DAG Storage with content addressing
pub struct MerkleDAGStorage {
    /// Storage directory
    storage_dir: PathBuf,
    /// Chunk size (default 1MB)
    chunk_size: usize,
    /// Enable deduplication
    enable_deduplication: bool,
    /// Storage entries (storage_id -> entry)
    entries: Arc<RwLock<HashMap<String, StorageEntry>>>,
    /// Reference tracking (root_hash -> list of storage_ids)
    references: Arc<RwLock<HashMap<String, Vec<String>>>>,
}

impl MerkleDAGStorage {
    /// Create new Merkle DAG storage
    pub fn new(
        storage_dir: PathBuf,
        chunk_size: usize,
        enable_deduplication: bool,
    ) -> Result<Self, Box<dyn std::error::Error>> {
        std::fs::create_dir_all(&storage_dir)?;

        Ok(Self {
            storage_dir,
            chunk_size,
            enable_deduplication,
            entries: Arc::new(RwLock::new(HashMap::new())),
            references: Arc::new(RwLock::new(HashMap::new())),
        })
    }

    /// Store data and return root hash
    pub fn store(&self, data: &[u8]) -> Result<String, Box<dyn std::error::Error>> {
        let mut chunks = Vec::new();
        let mut offset = 0;

        // Chunk data
        while offset < data.len() {
            let end = std::cmp::min(offset + self.chunk_size, data.len());
            let chunk_data = &data[offset..end];

            // Compute content hash
            let content_hash = self.compute_hash(chunk_data);

            // Determine storage ID
            let storage_id = if self.enable_deduplication {
                content_hash.clone()
            } else {
                // Unique storage ID with namespace
                let mut hasher = Hasher::new();
                hasher.update(b"byebut-bicc-unique-chunk-v1\0");
                hasher.update(&offset.to_le_bytes());
                hasher.update(content_hash.as_bytes());
                hasher.finalize().to_hex().to_string()
            };

            // Store chunk
            self.store_chunk(&storage_id, chunk_data.to_vec())?;

            chunks.push(ManifestChunk {
                storage_id: storage_id.clone(),
                content_hash,
            });

            offset = end;
        }

        // Create manifest
        let manifest = Manifest {
            version: 1,
            length: data.len() as u64,
            chunks,
        };

        // Serialize manifest
        let manifest_bytes = serde_json::to_vec(&manifest)?;
        let manifest_hash = self.compute_hash(&manifest_bytes);

        // Store manifest
        self.store_chunk(&manifest_hash, manifest_bytes)?;

        // Update references
        let chunk_ids: Vec<String> = manifest
            .chunks
            .iter()
            .map(|c| c.storage_id.clone())
            .collect();
        {
            let mut refs = self.references.write().unwrap_or_else(|e| e.into_inner());
            refs.insert(manifest_hash.clone(), chunk_ids);
        }

        Ok(manifest_hash)
    }

    /// Retrieve data by root hash
    pub fn retrieve(&self, root_hash: &str) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
        // Get references
        let chunk_ids = {
            let refs = self.references.read().unwrap_or_else(|e| e.into_inner());
            refs.get(root_hash)
                .ok_or_else(|| format!("Root hash {} not found", root_hash))?
                .clone()
        };

        // Retrieve manifest
        let manifest_bytes = self.retrieve_chunk(root_hash)?;
        let manifest: Manifest = serde_json::from_slice(&manifest_bytes)?;

        // Reconstruct data from chunks
        let mut data = Vec::with_capacity(manifest.length as usize);
        for chunk_ref in &manifest.chunks {
            let chunk_data = self.retrieve_chunk(&chunk_ref.storage_id)?;
            data.extend_from_slice(&chunk_data);
        }

        Ok(data)
    }

    /// Store single chunk
    fn store_chunk(
        &self,
        storage_id: &str,
        content: Vec<u8>,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let mut entries = self.entries.write().unwrap_or_else(|e| e.into_inner());

        if let Some(entry) = entries.get_mut(storage_id) {
            // Increment reference count
            let mut ref_count = entry.ref_count.blocking_lock();
            *ref_count += 1;
            *entry.last_accessed.blocking_lock() = std::time::Instant::now();
        } else {
            // New entry
            let size_bytes = content.len();
            let entry = StorageEntry {
                content,
                ref_count: Arc::new(AsyncMutex::new(1)),
                size_bytes,
                last_accessed: Arc::new(AsyncMutex::new(std::time::Instant::now())),
            };
            entries.insert(storage_id.to_string(), entry);
        }

        Ok(())
    }

    /// Retrieve single chunk
    fn retrieve_chunk(&self, storage_id: &str) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
        let entries = self.entries.read().unwrap_or_else(|e| e.into_inner());
        let entry = entries
            .get(storage_id)
            .ok_or_else(|| format!("Chunk {} not found", storage_id))?;

        Ok(entry.content.clone())
    }

    /// Compute BLAKE3 hash
    fn compute_hash(&self, data: &[u8]) -> String {
        let mut hasher = Hasher::new();
        hasher.update(data);
        hasher.finalize().to_hex().to_string()
    }

    /// Garbage collect unreferenced chunks
    pub fn garbage_collect(&self) -> Result<usize, Box<dyn std::error::Error>> {
        let mut entries = self.entries.write().unwrap_or_else(|e| e.into_inner());
        let refs = self.references.read().unwrap_or_else(|e| e.into_inner());

        // Collect all referenced storage IDs
        let mut referenced = std::collections::HashSet::new();
        for chunk_ids in refs.values() {
            for chunk_id in chunk_ids {
                referenced.insert(chunk_id.clone());
            }
        }

        // Remove unreferenced entries
        let mut removed = 0;
        entries.retain(|storage_id, entry| {
            if referenced.contains(storage_id) {
                true
            } else {
                removed += 1;
                false
            }
        });

        Ok(removed)
    }

    /// Get storage statistics
    pub fn stats(&self) -> BICCStats {
        let entries = self.entries.read().unwrap_or_else(|e| e.into_inner());
        let refs = self.references.read().unwrap_or_else(|e| e.into_inner());

        let total_chunks = entries.len();
        let total_bytes: usize = entries.values().map(|e| e.size_bytes).sum();
        let total_refs = refs.len();

        BICCStats {
            total_chunks,
            total_bytes,
            total_references: total_refs,
            chunk_size: self.chunk_size,
            deduplication_enabled: self.enable_deduplication,
        }
    }
}

/// BICC Statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BICCStats {
    pub total_chunks: usize,
    pub total_bytes: usize,
    pub total_references: usize,
    pub chunk_size: usize,
    pub deduplication_enabled: bool,
}
