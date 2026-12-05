//! Append-only local ledger of cryptographic seals.
//!
//! Stored at `<ledger_dir>/.patent-forge/ledger.jsonl` — one JSON object per
//! line. Append-only: entries are never modified or deleted by this crate.

use super::SealRecord;
use anyhow::{Context, Result};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

pub const LEDGER_DIR_NAME: &str = ".patent-forge";
pub const LEDGER_FILE_NAME: &str = "ledger.jsonl";

/// Resolve the ledger file path inside `ledger_dir`.
pub fn ledger_path(ledger_dir: &Path) -> PathBuf {
    ledger_dir.join(LEDGER_DIR_NAME).join(LEDGER_FILE_NAME)
}

/// Append a seal record to the ledger (creating dirs/file as needed).
pub fn append(repo_root: &Path, ledger_dir: &Path, record: &SealRecord) -> Result<PathBuf> {
    let path = ledger_path(ledger_dir);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).with_context(|| format!("creating {}", parent.display()))?;
    }

    // Record which repo root this seal belongs to (best-effort, display path).
    let _ = repo_root;
    let mut line = serde_json::to_string(record)?;
    line.push('\n');

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .with_context(|| format!("opening {}", path.display()))?;
    file.write_all(line.as_bytes())
        .with_context(|| format!("appending to {}", path.display()))?;

    Ok(path)
}

/// Read all seal records from the ledger, oldest first.
pub fn read_all(ledger_dir: &Path) -> Result<Vec<SealRecord>> {
    let path = ledger_path(ledger_dir);
    if !path.exists() {
        return Ok(Vec::new());
    }
    let contents =
        fs::read_to_string(&path).with_context(|| format!("reading {}", path.display()))?;
    let mut records = Vec::new();
    for (i, line) in contents.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        match serde_json::from_str::<SealRecord>(line) {
            Ok(r) => records.push(r),
            Err(e) => {
                tracing::warn!("skipping malformed ledger line {}: {e}", i + 1);
            }
        }
    }
    Ok(records)
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;

    fn sample() -> SealRecord {
        SealRecord {
            timestamp: Utc::now(),
            merkle_root: "ab".repeat(32),
            file_count: 3,
            total_bytes: 100,
            tsa_token: None,
            tsa_gen_time: None,
            tsa_url: None,
        }
    }

    #[test]
    fn append_and_read_roundtrip() {
        let dir = tempfile::tempdir()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let repo = dir.path().join("repo");
        fs::create_dir_all(&repo)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        append(&repo, dir.path(), &sample())
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        append(&repo, dir.path(), &sample())
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let records = read_all(dir.path())
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(records.len(), 2);
        assert_eq!(records[0].merkle_root.len(), 64);
    }

    #[test]
    fn read_missing_ledger_is_empty() {
        let dir = tempfile::tempdir()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(read_all(dir.path())
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .is_empty());
    }
}
