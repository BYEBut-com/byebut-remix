//! Code Mirror — passive self-reflection of the codebase.
//!
//! The mirror "looks at itself": it runs the existing `code_evolution`
//! engines (via `CodeInspector`) over configurable repo paths, persists
//! timestamped `MirrorSnapshot`s, computes drift between snapshots, and
//! produces prioritized `ImprovementOption`s — the options the system can
//! later act on (Phase 2: `CodeImprovementAgent`).
//!
//! See `docs/PLAN_CODE_MIRROR_2026-11-12.md`.

pub mod diff;
pub mod options;
pub mod snapshot;

pub use diff::{diff_snapshots, DriftReport, MirrorScoreDelta};
pub use options::{build_options, Effort, ImprovementOption, OptionStatus};
pub use snapshot::{
    append_snapshot, collect_files, compute_content_hash, compute_scores, detect_language,
    load_snapshot, load_snapshots, repo_root, resolve_scan_root, MirrorScores, MirrorSnapshot,
    SnapshotMeta, DEFAULT_SCAN_PATHS, MAX_FILE_BYTES,
};

use crate::agent_interface::code_inspector::{CodeInspector, InspectionRequest};
use crate::error::Result;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::Mutex;
use tracing::info;

/// Default roots scanned when the request does not specify paths.
const DEFAULT_PATHS: &[&str] = DEFAULT_SCAN_PATHS;

/// MirrorService — orchestrates snapshot → persist → diff → options.
pub struct MirrorService {
    inspector: Arc<Mutex<CodeInspector>>,
    data_dir: PathBuf,
}

impl MirrorService {
    pub fn new(inspector: Arc<Mutex<CodeInspector>>) -> Self {
        let data_dir = std::env::var("MIRROR_DATA_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("data").join("mirror"));
        Self { inspector, data_dir }
    }

    pub fn data_dir(&self) -> &PathBuf {
        &self.data_dir
    }

    /// Run a full inspection over the given paths (or defaults), persist the
    /// resulting snapshot, and return it.
    pub async fn take_snapshot(
        &self,
        paths: Option<Vec<String>>,
        categories: Option<Vec<String>>,
    ) -> Result<snapshot::MirrorSnapshot> {
        let requested = paths.unwrap_or_else(|| {
            DEFAULT_PATHS.iter().map(|s| s.to_string()).collect()
        });
        let roots: Vec<PathBuf> = requested.iter().map(|p| resolve_scan_root(p)).collect();

        let (files, files_skipped) = collect_files(&roots);
        info!(
            "MirrorService: collected {} files ({} skipped) from {} roots",
            files.len(),
            files_skipped,
            roots.len()
        );

        let content_hash = compute_content_hash(&files);
        let files_analyzed = files.len();
        let request = InspectionRequest { files, categories };
        let report = {
            let inspector = self.inspector.lock().await;
            inspector.inspect(&request).await?
        };

        let mut snap = snapshot::MirrorSnapshot::new(
            report.findings,
            files_skipped,
            files_analyzed,
        );
        snap.repo_commit = roots.first().and_then(git_head_commit);
        snap.content_hash = content_hash;

        append_snapshot(&self.data_dir, &snap)?;
        info!(
            "MirrorService: snapshot {} persisted ({} findings)",
            snap.snapshot_id,
            snap.findings.len()
        );
        Ok(snap)
    }

    pub fn list_snapshots(&self) -> Result<Vec<SnapshotMeta>> {
        Ok(load_snapshots(&self.data_dir)?
            .iter()
            .map(|s| s.meta())
            .collect())
    }

    pub fn get_snapshot(&self, id: &str) -> Result<Option<snapshot::MirrorSnapshot>> {
        load_snapshot(&self.data_dir, id)
    }

    /// Diff between two snapshots. `from`/`to` default to the last two.
    pub fn diff(&self, from: Option<&str>, to: Option<&str>) -> Result<DriftReport> {
        let snapshots = load_snapshots(&self.data_dir)?;
        let to_snap = match to {
            Some(id) => snapshots
                .iter()
                .find(|s| s.snapshot_id == id)
                .ok_or_else(|| {
                    crate::error::SidecarError::internal(format!("snapshot not found: {}", id))
                })?,
            None => snapshots.last().ok_or_else(|| {
                crate::error::SidecarError::internal("no snapshots available".to_string())
            })?,
        };
        let from_snap = match from {
            Some(id) => snapshots
                .iter()
                .find(|s| s.snapshot_id == id)
                .ok_or_else(|| {
                    crate::error::SidecarError::internal(format!("snapshot not found: {}", id))
                })?,
            None => {
                let idx = snapshots
                    .iter()
                    .position(|s| s.snapshot_id == to_snap.snapshot_id)
                    .unwrap_or(0);
                if idx == 0 {
                    return Err(crate::error::SidecarError::internal(
                        "need at least two snapshots for a diff".to_string(),
                    ));
                }
                &snapshots[idx - 1]
            }
        };
        Ok(diff_snapshots(from_snap, to_snap))
    }

    /// Prioritized improvement options derived from the latest snapshot.
    pub fn latest_options(&self, limit: usize) -> Result<Vec<ImprovementOption>> {
        let snapshots = load_snapshots(&self.data_dir)?;
        let latest = snapshots.last().ok_or_else(|| {
            crate::error::SidecarError::internal("no snapshots available".to_string())
        })?;
        Ok(build_options(latest, limit))
    }
}

/// Best-effort `git rev-parse HEAD` for provenance.
fn git_head_commit(root: &PathBuf) -> Option<String> {
    let output = std::process::Command::new("git")
        .args(["rev-parse", "HEAD"])
        .current_dir(root)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let commit = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if commit.is_empty() {
        None
    } else {
        Some(commit)
    }
}
