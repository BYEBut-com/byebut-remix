//! Núcleo 4 — Cryptographic Trade Secret Anchor & Timestamping Vault.
//!
//! Builds a SHA-256 merkle tree over the exact repository state, appends an
//! immutable ledger entry, and optionally anchors the root hash to an
//! RFC 3161 Time-Stamp Authority.

pub mod ledger;
pub mod merkle;
pub mod tsa;

use crate::ingest::IngestedFile;
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// A cryptographic seal over the exact state of a repository.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SealRecord {
    pub timestamp: DateTime<Utc>,
    /// SHA-256 merkle root over all ingested file content hashes.
    pub merkle_root: String,
    pub file_count: usize,
    pub total_bytes: u64,
    /// Optional RFC 3161 timestamp token (hex) if a TSA was requested.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tsa_token: Option<String>,
    /// TSA-certified time parsed from the token's TSTInfo.genTime.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tsa_gen_time: Option<String>,
    /// Optional TSA URL used.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tsa_url: Option<String>,
}

/// Compute the merkle root for a set of ingested files.
pub fn merkle_root_for(files: &[IngestedFile]) -> [u8; 32] {
    let leaves: Vec<(String, [u8; 32])> = files
        .iter()
        .map(|f| (f.rel_path.clone(), f.content_hash))
        .collect();
    merkle::merkle_root(&leaves)
}

/// Seal the repository: compute root, append to ledger, optionally TSA-anchor.
///
/// `ledger_dir` is where `.patent-forge/ledger.jsonl` lives. `tsa_url`, when
/// `Some`, requests an RFC 3161 timestamp for the merkle root.
pub fn seal_repo(
    files: &[IngestedFile],
    repo_root: &std::path::Path,
    ledger_dir: &std::path::Path,
    tsa_url: Option<&str>,
) -> Result<SealRecord> {
    let root = merkle_root_for(files);

    let (tsa_token, tsa_gen_time) = match tsa_url {
        Some(url) => {
            let token = tsa::request_timestamp(&root, url)
                .map_err(|e| anyhow::anyhow!("TSA request failed: {e}"))?;
            let gen_time = tsa::parse_timestamp_resp(&token)
                .and_then(|info| info.gen_time);
            (Some(hex::encode(&token)), gen_time)
        }
        None => (None, None),
    };

    let record = SealRecord {
        timestamp: Utc::now(),
        merkle_root: hex::encode(root),
        file_count: files.len(),
        total_bytes: files.iter().map(|f| f.size_bytes).sum(),
        tsa_token,
        tsa_gen_time,
        tsa_url: tsa_url.map(str::to_string),
    };

    ledger::append(repo_root, ledger_dir, &record)?;
    Ok(record)
}
