//! Mirror snapshots — the "reflection" persisted over time.
//!
//! A `MirrorSnapshot` captures the findings produced by `CodeInspector`
//! over a set of repo paths at a point in time, plus aggregate scores and
//! a content hash for change detection. Snapshots are appended to a JSONL
//! file under `data/mirror/` (local-first, consistent with Blind Relay).

use crate::agent_interface::code_inspector::{
    FindingCategory, FindingSeverity, InspectionFile, InspectionFinding,
};
use crate::error::Result;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use tracing::warn;
use uuid::Uuid;
use walkdir::WalkDir;

/// Default roots scanned when the request does not specify paths.
/// `server/` no tiene `src/` — el código vive en `routes/` y `services/`.
pub const DEFAULT_SCAN_PATHS: &[&str] = &[
    "rust-sidecar/src",
    "server/routes",
    "server/services",
    "landing-next/src",
];

/// Skip files larger than this (bytes).
pub const MAX_FILE_BYTES: u64 = 512 * 1024;

/// Rotate the JSONL store when it exceeds this size (bytes).
const MAX_STORE_BYTES: u64 = 32 * 1024 * 1024;
/// Snapshots kept after rotation.
const KEEP_SNAPSHOTS: usize = 100;

/// Directories never scanned.
const SKIP_DIRS: &[&str] = &[
    "target",
    "node_modules",
    ".git",
    "dist",
    ".next",
    "_attic",
    "recovery",
    ".bicc-cache",
    "coverage",
    ".turbo",
    "out",
    "build",
];

/// File extensions considered source code.
pub const SCAN_EXTENSIONS: &[&str] = &[
    "rs", "ts", "tsx", "js", "jsx", "py", "sol", "html", "css", "scss", "go",
];

// ─── Types ───────────────────────────────────────────────────────────────────

/// Aggregate health scores derived from findings (0-100, higher = healthier).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MirrorScores {
    pub security_score: f64,
    pub bug_risk_score: f64,
    pub performance_score: f64,
    pub overall_score: f64,
}

/// A point-in-time reflection of the codebase.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MirrorSnapshot {
    pub snapshot_id: String,
    pub created_at: String,
    pub repo_commit: Option<String>,
    pub files_scanned: usize,
    pub files_skipped: usize,
    pub content_hash: String,
    pub findings: Vec<InspectionFinding>,
    pub scores: MirrorScores,
    /// Espejo recursivo (Fase 4): archivos del propio módulo mirror
    /// (`src/mirror/`, `api/mirror.rs`, etc.) incluidos en el scan.
    #[serde(default)]
    pub self_files: usize,
    /// Findings que apuntan al propio código del espejo.
    #[serde(default)]
    pub self_findings: usize,
}

/// Lightweight listing entry (no findings payload).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotMeta {
    pub snapshot_id: String,
    pub created_at: String,
    pub repo_commit: Option<String>,
    pub files_scanned: usize,
    pub files_skipped: usize,
    pub content_hash: String,
    pub total_findings: usize,
    pub scores: MirrorScores,
    #[serde(default)]
    pub self_files: usize,
    #[serde(default)]
    pub self_findings: usize,
}

impl MirrorSnapshot {
    pub fn new(findings: Vec<InspectionFinding>, files_skipped: usize, files_scanned: usize) -> Self {
        let scores = compute_scores(&findings, files_scanned);
        Self {
            snapshot_id: Uuid::new_v4().to_string(),
            created_at: chrono::Utc::now().to_rfc3339(),
            repo_commit: None,
            files_scanned,
            files_skipped,
            content_hash: String::new(),
            findings,
            scores,
            self_files: 0,
            self_findings: 0,
        }
    }

    pub fn meta(&self) -> SnapshotMeta {
        SnapshotMeta {
            snapshot_id: self.snapshot_id.clone(),
            created_at: self.created_at.clone(),
            repo_commit: self.repo_commit.clone(),
            files_scanned: self.files_scanned,
            files_skipped: self.files_skipped,
            content_hash: self.content_hash.clone(),
            total_findings: self.findings.len(),
            scores: self.scores.clone(),
            self_files: self.self_files,
            self_findings: self.self_findings,
        }
    }
}

/// ¿El path es un archivo de test/spec? Los checks de SEO/A11y no aplican
/// (un `.test.tsx` no es una página) y credenciales en tests son fixtures.
pub fn is_test_path(path: &str) -> bool {
    let n = path.replace('\\', "/").to_ascii_lowercase();
    n.contains("/__tests__/")
        || n.contains("/tests/")
        || n.contains("/test/")
        || n.contains(".test.")
        || n.contains(".spec.")
        || n.ends_with("_test.rs")
        || n.ends_with("_test.go")
}

/// ¿El path pertenece al propio código del espejo? Cubre `src/mirror/`
/// (módulo) y `api/mirror.rs` / `mirror/*` en cualquier lado del repo.
pub fn is_mirror_path(path: &str) -> bool {
    let normalized = path.replace('\\', "/");
    normalized.contains("/mirror/")
        || normalized.ends_with("/mirror.rs")
        || normalized.starts_with("mirror/")
        || normalized == "mirror.rs"
}

// ─── Path resolution & file collection ───────────────────────────────────────

/// Repo root = parent of the sidecar working dir (sidecar runs from
/// `rust-sidecar/`). Falls back to cwd.
pub fn repo_root() -> PathBuf {
    std::env::current_dir()
        .ok()
        .and_then(|cwd| cwd.parent().map(|p| p.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."))
}

/// Resolve a scan path: absolute paths pass through; relative paths are
/// tried against cwd first, then against the repo root.
pub fn resolve_scan_root(path: &str) -> PathBuf {
    let p = Path::new(path);
    if p.is_absolute() {
        return p.to_path_buf();
    }
    let cwd_candidate = std::env::current_dir()
        .map(|cwd| cwd.join(p))
        .unwrap_or_else(|_| p.to_path_buf());
    if cwd_candidate.exists() {
        return cwd_candidate;
    }
    repo_root().join(p)
}

/// Walk the roots and collect scannable files. Returns (files, skipped_count).
pub fn collect_files(roots: &[PathBuf]) -> (Vec<InspectionFile>, usize) {
    let mut files = Vec::new();
    let mut skipped = 0usize;

    for root in roots {
        if !root.exists() {
            warn!("MirrorService: scan root does not exist: {}", root.display());
            continue;
        }
        for entry in WalkDir::new(root)
            .follow_links(false)
            .into_iter()
            .filter_entry(|e| {
                // Prune ignored directories entirely (no descent)
                if e.file_type().is_dir() {
                    return e
                        .file_name()
                        .to_str()
                        .map(|name| !SKIP_DIRS.contains(&name))
                        .unwrap_or(true);
                }
                true
            })
            .filter_map(|e| e.ok())
        {
            let path = entry.path();
            if !entry.file_type().is_file() {
                continue;
            }
            let ext_ok = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| SCAN_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
                .unwrap_or(false);
            if !ext_ok {
                continue;
            }
            let size_ok = entry
                .metadata()
                .map(|m| m.len() <= MAX_FILE_BYTES)
                .unwrap_or(false);
            if !size_ok {
                skipped += 1;
                continue;
            }
            match std::fs::read(path) {
                Ok(bytes) => {
                    let content = String::from_utf8_lossy(&bytes).to_string();
                    let display_path = path
                        .strip_prefix(repo_root())
                        .unwrap_or(path)
                        .to_string_lossy()
                        .replace('\\', "/");
                    files.push(InspectionFile {
                        path: display_path,
                        content,
                        language: Some(detect_language(path)),
                    });
                }
                Err(_) => skipped += 1,
            }
        }
    }

    files.sort_by(|a, b| a.path.cmp(&b.path));
    (files, skipped)
}

/// Best-effort language detection from file extension.
pub fn detect_language(path: &Path) -> String {
    path.extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
}

// ─── Hash & scores ───────────────────────────────────────────────────────────

/// sha256 over `path\0content` for every collected file (sorted by path).
pub fn compute_content_hash(files: &[InspectionFile]) -> String {
    let mut hasher = Sha256::new();
    for file in files {
        hasher.update(file.path.as_bytes());
        hasher.update([0u8]);
        hasher.update(file.content.as_bytes());
        hasher.update([0u8]);
    }
    hex::encode(hasher.finalize())
}

fn severity_weight(severity: &FindingSeverity) -> f64 {
    match severity {
        FindingSeverity::Critical => 25.0,
        FindingSeverity::Warning => 10.0,
        FindingSeverity::Info => 2.0,
    }
}

/// Densidad de referencia (calibrada 2026-11-13 contra el repo real):
/// findings ponderados por archivo. Un repo limpio (~1-5) puntúa >90;
/// este monorepo (~30-75 según categoría) puntúa ~20-65 — distingue
/// "sucio" de "catastrófico" en vez de clavarse en 0.
const DENSITY_SCALE: f64 = 50.0;

/// Score por categoría: 100·e^(−densidad/escala). La densidad es el peso
/// total de findings de la categoría dividido por los archivos escaneados —
/// un repo grande con muchos findings ya no se clava en 0: el score mide
/// *qué tan sucio está el código por archivo*, no el volumen absoluto.
fn category_score(
    findings: &[InspectionFinding],
    category: FindingCategory,
    files_scanned: usize,
) -> f64 {
    let weight: f64 = findings
        .iter()
        .filter(|f| f.category == category)
        .map(|f| severity_weight(&f.severity))
        .sum();
    let density = weight / files_scanned.max(1) as f64;
    (100.0 * (-density / DENSITY_SCALE).exp())
        .round()
        .clamp(0.0, 100.0)
}

/// Scores por categoría (0-100) + overall ponderado.
/// 0.4·security + 0.4·bug_risk + 0.2·performance.
pub fn compute_scores(findings: &[InspectionFinding], files_scanned: usize) -> MirrorScores {
    let security_score = category_score(findings, FindingCategory::Security, files_scanned);
    let bug_risk_score = category_score(findings, FindingCategory::BugRisk, files_scanned);
    let performance_score = category_score(findings, FindingCategory::Performance, files_scanned);
    let overall_score =
        0.4 * security_score + 0.4 * bug_risk_score + 0.2 * performance_score;
    MirrorScores {
        security_score,
        bug_risk_score,
        performance_score,
        overall_score,
    }
}

// ─── JSONL persistence ───────────────────────────────────────────────────────

fn store_path(data_dir: &Path) -> PathBuf {
    data_dir.join("snapshots.jsonl")
}

/// Append a snapshot; rotates the store when it exceeds MAX_STORE_BYTES.
pub fn append_snapshot(data_dir: &Path, snapshot: &MirrorSnapshot) -> Result<()> {
    std::fs::create_dir_all(data_dir)?;
    let path = store_path(data_dir);
    let mut line = serde_json::to_string(snapshot)?;
    line.push('\n');
    use std::io::Write;
    let mut file = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)?;
    file.write_all(line.as_bytes())?;

    // Rotation: keep the most recent KEEP_SNAPSHOTS lines.
    if std::fs::metadata(&path).map(|m| m.len() > MAX_STORE_BYTES).unwrap_or(false) {
        if let Ok(content) = std::fs::read_to_string(&path) {
            let lines: Vec<&str> = content.lines().collect();
            if lines.len() > KEEP_SNAPSHOTS {
                let kept = lines[lines.len() - KEEP_SNAPSHOTS..].join("\n") + "\n";
                std::fs::write(&path, kept)?;
            }
        }
    }
    Ok(())
}

/// Load every persisted snapshot (oldest → newest).
pub fn load_snapshots(data_dir: &Path) -> Result<Vec<MirrorSnapshot>> {
    let path = store_path(data_dir);
    if !path.exists() {
        return Ok(Vec::new());
    }
    let content = std::fs::read_to_string(&path)?;
    let mut out = Vec::new();
    for line in content.lines() {
        if line.trim().is_empty() {
            continue;
        }
        match serde_json::from_str::<MirrorSnapshot>(line) {
            Ok(s) => out.push(s),
            Err(e) => warn!("MirrorService: skipping corrupt snapshot line: {}", e),
        }
    }
    Ok(out)
}

pub fn load_snapshot(data_dir: &Path, id: &str) -> Result<Option<MirrorSnapshot>> {
    Ok(load_snapshots(data_dir)?
        .into_iter()
        .find(|s| s.snapshot_id == id))
}

#[cfg(test)]
mod tests {
    use super::is_test_path;

    #[test]
    fn test_paths_detected() {
        for p in [
            "landing-next/src/__tests__/OptimizedThumbnail.test.tsx",
            "server/auth-store.test.ts",
            "rust-sidecar/src/foo_test.rs",
            "pkg/tests/integration.spec.ts",
            "a/b/login_test.go",
        ] {
            assert!(is_test_path(p), "expected test path: {p}");
        }
    }

    #[test]
    fn source_paths_not_flagged() {
        for p in [
            "rust-sidecar/src/main.rs",
            "landing-next/src/components/Button.tsx",
            "server/routes/latest.ts",
            "docs/latest.md",
        ] {
            assert!(!is_test_path(p), "unexpected test path: {p}");
        }
    }
}
