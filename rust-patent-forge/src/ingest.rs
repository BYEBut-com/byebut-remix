//! Sovereign repository ingestion — scans a local repo strictly in-memory,
//! computes per-file content hashes, and never transmits source code.

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    Rust,
    TypeScript,
    Go,
    Python,
    Java,
    Kotlin,
    CSharp,
    Php,
    Cpp,
    C,
    Solidity,
    Other,
}

impl Language {
    pub fn from_extension(ext: &str) -> Self {
        match ext {
            "rs" => Language::Rust,
            "ts" | "tsx" | "mts" | "cts" => Language::TypeScript,
            "js" | "jsx" | "mjs" | "cjs" => Language::TypeScript,
            "go" => Language::Go,
            "py" | "pyi" => Language::Python,
            "java" => Language::Java,
            "kt" | "kts" => Language::Kotlin,
            "cs" | "csx" => Language::CSharp,
            "php" | "phtml" => Language::Php,
            "cpp" | "cc" | "cxx" | "hpp" | "hh" | "hxx" => Language::Cpp,
            "c" | "h" => Language::C,
            "sol" => Language::Solidity,
            _ => Language::Other,
        }
    }
}

/// Directories that are never ingested (build artifacts, deps, VCS).
pub const EXCLUDED_DIRS: &[&str] = &[
    ".git",
    "target",
    "node_modules",
    "vendor",
    "dist",
    "build",
    ".next",
    "out",
    "coverage",
    ".turbo",
    ".vercel",
    "__pycache__",
    ".venv",
    "venv",
    ".patent-forge",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngestedFile {
    pub path: PathBuf,
    pub rel_path: String,
    pub language: Language,
    /// SHA-256 of raw file contents.
    pub content_hash: [u8; 32],
    pub size_bytes: u64,
}

impl IngestedFile {
    pub fn content(&self) -> Result<String> {
        Ok(std::fs::read_to_string(&self.path)
            .with_context(|| format!("reading {}", self.path.display()))?)
    }
}

/// Manifests/dependency files that inform dependency analysis even though
/// they are not source code in a programming language.
pub const MANIFEST_NAMES: &[&str] = &[
    "Cargo.toml",
    "package.json",
    "go.mod",
    "requirements.txt",
    "pyproject.toml",
    "pom.xml",
    "build.gradle",
    "build.gradle.kts",
    "Gemfile",
    "composer.json",
];

/// Walk `root` and return all ingestable source files with content hashes.
///
/// Strictly local: reads files from disk, no network access.
pub fn ingest_repo(root: &Path) -> Result<Vec<IngestedFile>> {
    let root = root.canonicalize().context("canonicalizing repo root")?;
    let mut files = Vec::new();

    for entry in WalkDir::new(&root)
        .into_iter()
        .filter_entry(|e| {
            !(e.file_type().is_dir()
                && EXCLUDED_DIRS.contains(&e.file_name().to_string_lossy().as_ref()))
        })
    {
        let entry = entry?;
        if !entry.file_type().is_file() {
            continue;
        }
        let path = entry.path();
        let file_name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
        let is_manifest = MANIFEST_NAMES.contains(&file_name);
        let language = if is_manifest {
            Language::Other
        } else {
            match path.extension().and_then(|e| e.to_str()) {
                Some(ext) => Language::from_extension(ext),
                None => continue,
            }
        };
        if matches!(language, Language::Other) && !is_manifest {
            continue;
        }

        let bytes = std::fs::read(path)
            .with_context(|| format!("reading {}", path.display()))?;
        // Skip binary-ish files larger than a sane cap or with NUL bytes.
        if bytes.len() > 2_000_000 || bytes.contains(&0) {
            continue;
        }
        let mut hash = [0u8; 32];
        hash.copy_from_slice(&Sha256::digest(&bytes));

        let rel_path = path
            .strip_prefix(&root)
            .unwrap_or(path)
            .to_string_lossy()
            .replace('\\', "/");

        files.push(IngestedFile {
            path: path.to_path_buf(),
            rel_path,
            language,
            content_hash: hash,
            size_bytes: bytes.len() as u64,
        });
    }

    files.sort_by(|a, b| a.rel_path.cmp(&b.rel_path));
    Ok(files)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn language_from_extension() {
        assert_eq!(Language::from_extension("rs"), Language::Rust);
        assert_eq!(Language::from_extension("tsx"), Language::TypeScript);
        assert_eq!(Language::from_extension("go"), Language::Go);
        assert_eq!(Language::from_extension("xyz"), Language::Other);
    }

    #[test]
    fn ingests_fixture_repo() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("lib.rs"), "pub fn main() {}").unwrap();
        fs::create_dir_all(dir.path().join("target")).unwrap();
        fs::write(dir.path().join("target").join("skip.rs"), "pub fn x() {}").unwrap();

        let files = ingest_repo(dir.path()).unwrap();
        assert_eq!(files.len(), 1);
        assert_eq!(files[0].language, Language::Rust);
        assert_eq!(files[0].content_hash.len(), 32);
    }
}
