//! Write-Ahead Log (WAL) + Merkle-Tree Self-Healing Checkpoints
//!
//! Designed for Crash-Only operation on ByeBut local-first core:
//! - Every state mutation is appended to a hash-chained WAL before acknowledgment.
//! - Each frame carries a monotonic `logical_clock` (resilient to OS clock skew).
//! - Binary Merkle tree checkpoints store full internal levels so corruption can be
//!   pinpointed to specific leaves/branches instead of discarding the entire history.
//! - Atomic A/B checkpoint commits (`checkpoint.json` + `checkpoint.prev.json`)
//!   use temp-file + `sync_all` + `rename` so sudden power loss never leaves a
//!   half-written snapshot.

use chrono::Utc;
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, File, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::time::Instant;

use crate::error::{Result, SidecarError};

const GENESIS_HASH: &str = "0000000000000000000000000000000000000000000000000000000000000000";
const EMPTY_TREE_LABEL: &[u8] = b"EMPTY_MERKLE_TREE";

/// Computes a hex SHA-256 hash of the given bytes.
pub fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

/// Computes a binary Merkle tree root matching `co2_tracker::compute_merkle_root`.
pub fn compute_merkle_levels(leaf_hashes: &[String]) -> Vec<Vec<String>> {
    if leaf_hashes.is_empty() {
        return vec![vec![sha256_hex(EMPTY_TREE_LABEL)]];
    }

    let mut levels = Vec::new();
    let mut current = leaf_hashes.to_vec();
    levels.push(current.clone());

    while current.len() > 1 {
        let mut next = Vec::with_capacity(current.len().div_ceil(2));
        for chunk in current.chunks(2) {
            let mut hasher = Sha256::new();
            hasher.update(chunk[0].as_bytes());
            if let Some(right) = chunk.get(1) {
                hasher.update(right.as_bytes());
            } else {
                hasher.update(chunk[0].as_bytes());
            }
            next.push(hex::encode(hasher.finalize()));
        }
        levels.push(next.clone());
        current = next;
    }

    levels
}

/// Inclusion proof sibling for a single Merkle level.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MerkleProofStep {
    pub sibling_hash: String,
    /// `true` if `sibling_hash` is on the left side (`hash(sibling || current)`).
    pub sibling_is_left: bool,
}

/// Verifiable inclusion proof for one leaf in a `MerkleTree`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MerkleProof {
    pub leaf_index: usize,
    pub steps: Vec<MerkleProofStep>,
}

/// Full binary Merkle tree retaining intermediate levels for branch-level healing.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MerkleTree {
    pub levels: Vec<Vec<String>>,
}

impl MerkleTree {
    /// Builds a Merkle tree from leaf hashes.
    pub fn build(leaf_hashes: &[String]) -> Self {
        Self {
            levels: compute_merkle_levels(leaf_hashes),
        }
    }

    /// Returns the root hash.
    pub fn root(&self) -> String {
        self.levels
            .last()
            .and_then(|top| top.first())
            .cloned()
            .unwrap_or_else(|| sha256_hex(EMPTY_TREE_LABEL))
    }

    /// Generates an inclusion proof for `leaf_index`.
    pub fn proof(&self, leaf_index: usize) -> Option<MerkleProof> {
        let leaf_level = self.levels.first()?;
        if leaf_index >= leaf_level.len() {
            return None;
        }
        let mut idx = leaf_index;
        let mut steps = Vec::with_capacity(self.levels.len().saturating_sub(1));

        for level in self.levels.iter().take(self.levels.len().saturating_sub(1)) {
            let sibling_is_left = idx % 2 == 1;
            let sibling_idx = if sibling_is_left {
                idx.saturating_sub(1)
            } else {
                let candidate = idx.saturating_add(1);
                if candidate < level.len() {
                    candidate
                } else {
                    idx
                }
            };
            let sibling_hash = level.get(sibling_idx)?.clone();
            steps.push(MerkleProofStep {
                sibling_hash,
                sibling_is_left,
            });
            idx /= 2;
        }

        Some(MerkleProof { leaf_index, steps })
    }

    /// Verifies a leaf hash against an expected root using an inclusion proof.
    pub fn verify_proof(leaf_hash: &str, proof: &MerkleProof, expected_root: &str) -> bool {
        let mut current = leaf_hash.to_string();
        for step in &proof.steps {
            let mut hasher = Sha256::new();
            if step.sibling_is_left {
                hasher.update(step.sibling_hash.as_bytes());
                hasher.update(current.as_bytes());
            } else {
                hasher.update(current.as_bytes());
                hasher.update(step.sibling_hash.as_bytes());
            }
            current = hex::encode(hasher.finalize());
        }
        current == expected_root
    }

    /// Identifies exact leaf indices whose hashes diverge from a trusted reference tree.
    ///
    /// Traverses top-down from the root, pruning matching subtrees so healthy
    /// branches are never touched during self-healing.
    pub fn find_corrupted_leaves(&self, trusted: &MerkleTree) -> Vec<usize> {
        if self.root() == trusted.root() {
            return Vec::new();
        }

        let local_leaves = match self.levels.first() {
            Some(l) => l,
            None => return Vec::new(),
        };
        let trusted_leaves = match trusted.levels.first() {
            Some(l) => l,
            None => return (0..local_leaves.len()).collect(),
        };

        let max_leaves = local_leaves.len().max(trusted_leaves.len());
        if self.levels.len() != trusted.levels.len() || local_leaves.len() != trusted_leaves.len() {
            let mut corrupted = Vec::new();
            for idx in 0..max_leaves {
                if local_leaves.get(idx) != trusted_leaves.get(idx) {
                    corrupted.push(idx);
                }
            }
            return corrupted;
        }

        let mut corrupted = Vec::new();
        let top_level = self.levels.len().saturating_sub(1);
        let mut stack = vec![(top_level, 0usize)];

        while let Some((level, node_idx)) = stack.pop() {
            let local_hash = self.levels.get(level).and_then(|lvl| lvl.get(node_idx));
            let trusted_hash = trusted.levels.get(level).and_then(|lvl| lvl.get(node_idx));
            if local_hash == trusted_hash {
                continue;
            }
            if level == 0 {
                corrupted.push(node_idx);
                continue;
            }
            let child_level = level.saturating_sub(1);
            let left_idx = node_idx.saturating_mul(2);
            let right_idx = left_idx.saturating_add(1);
            if right_idx < self.levels.get(child_level).map_or(0, Vec::len) {
                stack.push((child_level, right_idx));
            }
            stack.push((child_level, left_idx));
        }

        corrupted.sort_unstable();
        corrupted
    }
}

/// Immutable, hash-chained Write-Ahead Log record.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WalFrame<T> {
    pub seq: u64,
    pub logical_clock: u64,
    pub wall_ts_ms: i64,
    pub prev_hash: String,
    pub entry_hash: String,
    pub payload: T,
}

impl<T: Serialize> WalFrame<T> {
    fn compute_hash(
        seq: u64,
        logical_clock: u64,
        wall_ts_ms: i64,
        prev_hash: &str,
        payload: &T,
    ) -> Result<String> {
        let payload_json = serde_json::to_string(payload).map_err(SidecarError::Serialization)?;
        let mut hasher = Sha256::new();
        hasher.update(seq.to_le_bytes());
        hasher.update(logical_clock.to_le_bytes());
        hasher.update(wall_ts_ms.to_le_bytes());
        hasher.update(prev_hash.as_bytes());
        hasher.update(payload_json.as_bytes());
        Ok(hex::encode(hasher.finalize()))
    }

    pub fn verify_integrity(&self) -> bool {
        Self::compute_hash(
            self.seq,
            self.logical_clock,
            self.wall_ts_ms,
            &self.prev_hash,
            &self.payload,
        )
        .is_ok_and(|computed| computed == self.entry_hash)
    }
}

/// Atomic snapshot checkpoint protected by a Merkle tree and state digest.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MerkleCheckpoint<S> {
    pub version: u32,
    pub last_seq: u64,
    pub logical_clock: u64,
    pub created_at_ms: i64,
    pub state_hash: String,
    pub merkle_root: String,
    pub merkle_tree: MerkleTree,
    pub last_wal_hash: String,
    pub state: S,
}

impl<S: Serialize> MerkleCheckpoint<S> {
    pub fn build(
        last_seq: u64,
        logical_clock: u64,
        last_wal_hash: String,
        leaf_hashes: &[String],
        state: S,
    ) -> Result<Self> {
        let state_bytes = serde_json::to_vec(&state).map_err(SidecarError::Serialization)?;
        let state_hash = sha256_hex(&state_bytes);
        let merkle_tree = MerkleTree::build(leaf_hashes);
        let merkle_root = merkle_tree.root();

        Ok(Self {
            version: 1,
            last_seq,
            logical_clock,
            created_at_ms: Utc::now().timestamp_millis(),
            state_hash,
            merkle_root,
            merkle_tree,
            last_wal_hash,
            state,
        })
    }

    pub fn verify(&self) -> bool {
        let Ok(state_bytes) = serde_json::to_vec(&self.state) else {
            return false;
        };
        if sha256_hex(&state_bytes) != self.state_hash {
            return false;
        }
        let Some(leaves) = self.merkle_tree.levels.first() else {
            return false;
        };
        let rebuilt = MerkleTree::build(leaves);
        rebuilt.root() == self.merkle_root && self.merkle_tree.root() == self.merkle_root
    }
}

/// Diagnostics produced during Crash-Only startup recovery.
#[derive(Debug, Clone)]
pub struct RecoveryReport<S, T> {
    pub checkpoint: Option<MerkleCheckpoint<S>>,
    pub replayed_frames: Vec<WalFrame<T>>,
    pub skipped_corrupted_frames: usize,
    pub clock_discontinuities: usize,
    pub used_backup_checkpoint: bool,
    pub primary_checkpoint_corrupted: bool,
    pub recovery_duration_ms: u128,
}

/// Crash-Only WAL + A/B Merkle checkpoint store.
pub struct ResilientWal {
    dir: PathBuf,
    wal_path: PathBuf,
    checkpoint_path: PathBuf,
    backup_checkpoint_path: PathBuf,
    next_seq: u64,
    logical_clock: u64,
    last_hash: String,
}

impl ResilientWal {
    /// Opens or initializes a WAL directory without failing on empty disk state.
    pub fn open(dir: impl AsRef<Path>) -> Result<Self> {
        let dir = dir.as_ref().to_path_buf();
        fs::create_dir_all(&dir).map_err(SidecarError::Io)?;
        let wal_path = dir.join("events.wal");
        let checkpoint_path = dir.join("checkpoint.json");
        let backup_checkpoint_path = dir.join("checkpoint.prev.json");

        Ok(Self {
            dir,
            wal_path,
            checkpoint_path,
            backup_checkpoint_path,
            next_seq: 1,
            logical_clock: 0,
            last_hash: GENESIS_HASH.to_string(),
        })
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    pub fn wal_path(&self) -> &Path {
        &self.wal_path
    }

    pub fn current_seq(&self) -> u64 {
        self.next_seq.saturating_sub(1)
    }

    pub fn logical_clock(&self) -> u64 {
        self.logical_clock
    }

    pub fn last_hash(&self) -> &str {
        &self.last_hash
    }

    /// Appends a single immutable event frame to the WAL with `sync_data()`.
    pub fn append<T: Serialize>(&mut self, payload: T) -> Result<WalFrame<T>> {
        let seq = self.next_seq;
        let logical_clock = self.logical_clock.saturating_add(1);
        let wall_ts_ms = Utc::now().timestamp_millis();
        let prev_hash = self.last_hash.clone();
        let entry_hash =
            WalFrame::compute_hash(seq, logical_clock, wall_ts_ms, &prev_hash, &payload)?;

        let frame = WalFrame {
            seq,
            logical_clock,
            wall_ts_ms,
            prev_hash,
            entry_hash: entry_hash.clone(),
            payload,
        };

        let mut encoded = serde_json::to_string(&frame).map_err(SidecarError::Serialization)?;
        encoded.push('\n');

        let mut file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.wal_path)
            .map_err(SidecarError::Io)?;
        file.write_all(encoded.as_bytes())
            .map_err(SidecarError::Io)?;
        file.sync_data().map_err(SidecarError::Io)?;

        self.next_seq = seq.saturating_add(1);
        self.logical_clock = logical_clock;
        self.last_hash = entry_hash;

        Ok(frame)
    }

    /// Writes a verified Merkle checkpoint atomically using A/B rotation.
    ///
    /// Never overwrites the live checkpoint in place: writes to `.tmp`, calls
    /// `sync_all`, rotates current → `.prev`, and atomically renames `.tmp` → live.
    pub fn commit_checkpoint<S: Serialize>(
        &self,
        leaf_hashes: &[String],
        state: S,
    ) -> Result<MerkleCheckpoint<S>> {
        let checkpoint = MerkleCheckpoint::build(
            self.current_seq(),
            self.logical_clock,
            self.last_hash.clone(),
            leaf_hashes,
            state,
        )?;

        let encoded = serde_json::to_vec_pretty(&checkpoint).map_err(SidecarError::Serialization)?;
        let tmp_path = self.dir.join("checkpoint.json.tmp");
        {
            let mut file = File::create(&tmp_path).map_err(SidecarError::Io)?;
            file.write_all(&encoded).map_err(SidecarError::Io)?;
            file.sync_all().map_err(SidecarError::Io)?;
        }

        if self.checkpoint_path.exists() {
            // Preserve previous valid checkpoint for A/B rollback.
            let _ = fs::copy(&self.checkpoint_path, &self.backup_checkpoint_path);
        }

        fs::rename(&tmp_path, &self.checkpoint_path).map_err(SidecarError::Io)?;
        Ok(checkpoint)
    }

    /// Reconstructs state from the best valid checkpoint plus uncheckpointed WAL frames.
    ///
    /// Torn or tampered tail frames are isolated and skipped without failing startup.
    pub fn recover<S, T>(&mut self) -> Result<RecoveryReport<S, T>>
    where
        S: Serialize + DeserializeOwned,
        T: Serialize + DeserializeOwned,
    {
        let start = Instant::now();
        let mut primary_checkpoint_corrupted = false;
        let mut used_backup_checkpoint = false;

        let checkpoint = match Self::load_verified_checkpoint::<S>(&self.checkpoint_path) {
            Some(cp) => Some(cp),
            None => {
                if self.checkpoint_path.exists() {
                    primary_checkpoint_corrupted = true;
                }
                match Self::load_verified_checkpoint::<S>(&self.backup_checkpoint_path) {
                    Some(backup) => {
                        used_backup_checkpoint = true;
                        Some(backup)
                    }
                    None => None,
                }
            }
        };

        let (base_seq, mut expected_clock, mut expected_prev_hash) = match &checkpoint {
            Some(cp) => (cp.last_seq, cp.logical_clock, cp.last_wal_hash.clone()),
            None => (0, 0, GENESIS_HASH.to_string()),
        };

        let mut replayed_frames = Vec::new();
        let mut skipped_corrupted_frames = 0usize;
        let mut clock_discontinuities = 0usize;
        let mut highest_seq = base_seq;

        if self.wal_path.exists() {
            let file = File::open(&self.wal_path).map_err(SidecarError::Io)?;
            let reader = BufReader::new(file);

            for line_res in reader.lines() {
                let Ok(line) = line_res else {
                    skipped_corrupted_frames = skipped_corrupted_frames.saturating_add(1);
                    continue;
                };
                if line.trim().is_empty() {
                    continue;
                }
                let Ok(frame) = serde_json::from_str::<WalFrame<T>>(&line) else {
                    skipped_corrupted_frames = skipped_corrupted_frames.saturating_add(1);
                    continue;
                };
                if frame.seq <= base_seq {
                    continue;
                }
                if !frame.verify_integrity() {
                    skipped_corrupted_frames = skipped_corrupted_frames.saturating_add(1);
                    continue;
                }
                if frame.prev_hash != expected_prev_hash {
                    skipped_corrupted_frames = skipped_corrupted_frames.saturating_add(1);
                    continue;
                }
                if frame.logical_clock < expected_clock {
                    clock_discontinuities = clock_discontinuities.saturating_add(1);
                } else {
                    expected_clock = frame.logical_clock;
                }

                expected_prev_hash = frame.entry_hash.clone();
                highest_seq = frame.seq;
                replayed_frames.push(frame);
            }
        }

        self.next_seq = highest_seq.saturating_add(1);
        self.logical_clock = expected_clock;
        self.last_hash = expected_prev_hash;

        Ok(RecoveryReport {
            checkpoint,
            replayed_frames,
            skipped_corrupted_frames,
            clock_discontinuities,
            used_backup_checkpoint,
            primary_checkpoint_corrupted,
            recovery_duration_ms: start.elapsed().as_millis(),
        })
    }

    fn load_verified_checkpoint<S: Serialize + DeserializeOwned>(
        path: &Path,
    ) -> Option<MerkleCheckpoint<S>> {
        let content = fs::read_to_string(path).ok()?;
        let cp = serde_json::from_str::<MerkleCheckpoint<S>>(&content).ok()?;
        cp.verify().then_some(cp)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
    struct DummyEvent {
        user_id: String,
        co2_grams: u64,
    }

    #[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
    struct DummyState {
        total_grams: u64,
        leaf_hashes: Vec<String>,
    }

    #[test]
    fn merkle_proof_and_branch_corruption_localization() {
        let leaves: Vec<String> = (0..8)
            .map(|i| sha256_hex(format!("event-{i}").as_bytes()))
            .collect();
        let trusted = MerkleTree::build(&leaves);

        let proof = trusted.proof(5).expect("proof for leaf 5");
        assert!(MerkleTree::verify_proof(&leaves[5], &proof, &trusted.root()));
        assert!(!MerkleTree::verify_proof("tampered", &proof, &trusted.root()));

        let mut damaged_leaves = leaves.clone();
        damaged_leaves[2] = sha256_hex(b"corrupted-2");
        damaged_leaves[6] = sha256_hex(b"corrupted-6");
        let damaged = MerkleTree::build(&damaged_leaves);

        assert_eq!(damaged.find_corrupted_leaves(&trusted), vec![2, 6]);
    }

    #[test]
    fn wal_replays_after_crash_and_skips_torn_tail_frame() {
        let dir = tempdir().expect("tempdir");
        let mut wal = ResilientWal::open(dir.path()).expect("open wal");

        let f1 = wal
            .append(DummyEvent {
                user_id: "u1".into(),
                co2_grams: 120,
            })
            .expect("append 1");
        let f2 = wal
            .append(DummyEvent {
                user_id: "u2".into(),
                co2_grams: 80,
            })
            .expect("append 2");

        let leaf_hashes = vec![f1.entry_hash.clone(), f2.entry_hash.clone()];
        wal.commit_checkpoint(
            &leaf_hashes,
            DummyState {
                total_grams: 200,
                leaf_hashes: leaf_hashes.clone(),
            },
        )
        .expect("checkpoint");

        let f3 = wal
            .append(DummyEvent {
                user_id: "u3".into(),
                co2_grams: 50,
            })
            .expect("append 3");

        // Simulate abrupt power cut leaving a half-written JSON line at tail.
        let mut raw = OpenOptions::new()
            .append(true)
            .open(wal.wal_path())
            .expect("open raw wal");
        writeln!(raw, "{{\"seq\":4,\"broken_json").expect("inject torn frame");

        let mut reopened = ResilientWal::open(dir.path()).expect("reopen wal");
        let report = reopened
            .recover::<DummyState, DummyEvent>()
            .expect("recover");

        assert!(!report.primary_checkpoint_corrupted);
        assert!(!report.used_backup_checkpoint);
        assert_eq!(report.skipped_corrupted_frames, 1);
        assert_eq!(
            report.checkpoint.as_ref().expect("checkpoint").state.total_grams,
            200
        );
        assert_eq!(report.replayed_frames.len(), 1);
        assert_eq!(report.replayed_frames[0].seq, f3.seq);
        assert_eq!(report.replayed_frames[0].payload.co2_grams, 50);
    }

    #[test]
    fn corrupted_primary_checkpoint_falls_back_to_ab_backup() {
        let dir = tempdir().expect("tempdir");
        let mut wal = ResilientWal::open(dir.path()).expect("open wal");

        let f1 = wal
            .append(DummyEvent {
                user_id: "u1".into(),
                co2_grams: 100,
            })
            .expect("append 1");
        wal.commit_checkpoint(
            &[f1.entry_hash.clone()],
            DummyState {
                total_grams: 100,
                leaf_hashes: vec![f1.entry_hash.clone()],
            },
        )
        .expect("cp1");

        let f2 = wal
            .append(DummyEvent {
                user_id: "u1".into(),
                co2_grams: 40,
            })
            .expect("append 2");
        wal.commit_checkpoint(
            &[f1.entry_hash.clone(), f2.entry_hash.clone()],
            DummyState {
                total_grams: 140,
                leaf_hashes: vec![f1.entry_hash, f2.entry_hash],
            },
        )
        .expect("cp2");

        // Corrupt live checkpoint.json on disk.
        fs::write(dir.path().join("checkpoint.json"), b"{corrupted}").expect("corrupt live cp");

        let mut reopened = ResilientWal::open(dir.path()).expect("reopen wal");
        let report = reopened
            .recover::<DummyState, DummyEvent>()
            .expect("recover");

        assert!(report.primary_checkpoint_corrupted);
        assert!(report.used_backup_checkpoint);
        assert_eq!(
            report.checkpoint.as_ref().expect("backup cp").state.total_grams,
            100
        );
        // Frame 2 is replayed seamlessly from the WAL on top of backup checkpoint 1.
        assert_eq!(report.replayed_frames.len(), 1);
        assert_eq!(report.replayed_frames[0].payload.co2_grams, 40);
    }
}
