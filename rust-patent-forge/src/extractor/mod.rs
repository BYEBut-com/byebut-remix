//! Núcleo 1 — Source Code Heuristic & Invariant Extractor.
//!
//! Decomposes source files (Rust, TypeScript, Go, Python, Java/Kotlin,
//! C/C++, Solidity) into technical invariants and scores each against an
//! obviousness threshold. Heuristic MVP: regex-based static analysis —
//! tree-sitter AST parsing is planned for a later phase.

pub mod ast;
pub mod dual_track;
pub mod flow;
pub mod go_lang;
pub mod invariants;
pub mod rust_lang;
pub mod ts_lang;

use crate::ingest::{IngestedFile, Language};
use invariants::{ItemKind, Invariant, SingularityVector};

/// A raw item found in a file before metrics are attached.
#[derive(Debug)]
pub struct RawItem {
    pub name: String,
    pub kind: ItemKind,
    /// First matching line, trimmed, used as the item's signature.
    pub signature: String,
}

/// Crypto primitive references counted toward singularity.
pub const CRYPTO_TERMS: &[&str] = &[
    "sha256", "sha2", "sha1", "sha512", "md5", "blake", "keccak", "aes", "hmac",
    "ed25519", "rsa", "ecdsa", "encrypt", "decrypt", "sign", "verify", "digest",
    "bcrypt", "argon", "pbkdf", "hkdf", "merkle", "cipher", "nonce",
];

/// Concurrency primitive references counted toward singularity.
pub const CONCURRENCY_TERMS: &[&str] = &[
    "tokio", "spawn", "mutex", "rwlock", "semaphore", "mpsc", "channel",
    "atomic", "thread", "rayon", "async_runtime", "goroutine", "go func",
    "synchronized", "concurrent", "parallel",
];

/// Combined regex matching any term in one pass — orders of magnitude faster
/// than scanning the haystack once per term.
fn terms_regex(terms: &[&str]) -> regex::Regex {
    let pattern = terms
        .iter()
        .map(|t| regex::escape(t))
        .collect::<Vec<_>>()
        .join("|");
    regex::Regex::new(&pattern).unwrap()
}

/// Count occurrences of any term in a single scan.
fn count_terms(haystack_lower: &str, terms: &[&str]) -> usize {
    static CRYPTO_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    static CONC_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    let re = if terms == CRYPTO_TERMS {
        CRYPTO_RE.get_or_init(|| terms_regex(CRYPTO_TERMS))
    } else {
        CONC_RE.get_or_init(|| terms_regex(CONCURRENCY_TERMS))
    };
    re.find_iter(haystack_lower).count()
}

/// Compute per-file singularity metrics shared by all language extractors.
pub fn file_metrics(file: &IngestedFile, content: &str) -> SingularityVector {
    let lower = content.to_lowercase();
    let loc = content.lines().count();

    SingularityVector {
        items_in_file: 0, // filled by caller after extraction
        trait_impls: count_trait_impls(content),
        public_functions: count_public_functions(content, file.language),
        unsafe_blocks: lower.matches("unsafe").count(),
        async_blocks: lower.matches("async").count() + lower.matches("await").count(),
        crypto_refs: count_terms(&lower, CRYPTO_TERMS),
        concurrency_refs: count_terms(&lower, CONCURRENCY_TERMS),
        dependency_count: 0, // filled by `extract_repo` from manifests
        loc,
    }
}

/// Heuristic count of trait/interface implementation relationships.
fn count_trait_impls(content: &str) -> usize {
    content
        .lines()
        .filter(|l| {
            let t = l.trim_start();
            t.starts_with("impl ") && t.contains(" for ")
                || t.contains(" implements ")
                || t.contains(" inherits ")
                || t.contains(" extends ")
        })
        .count()
}

/// Heuristic count of public/top-level functions.
fn count_public_functions(content: &str, lang: Language) -> usize {
    let patterns: &[&str] = match lang {
        Language::Rust => &["pub fn", "pub async fn", "pub unsafe fn"],
        Language::TypeScript => &["export function", "export async function"],
        Language::Go => &["func "],
        Language::Python => &["def ", "async def "],
        Language::Java => &["public ", "private ", "protected "],
        _ => &["fn ", "func ", "function "],
    };
    content
        .lines()
        .filter(|l| {
            let t = l.trim_start();
            patterns.iter().any(|p| t.starts_with(p))
        })
        .count()
}

/// Extract raw items from a single file.
///
/// Tree-sitter AST parsing is attempted first for supported languages
/// (Rust, TypeScript/TSX, Go, Python); the regex extractors remain as
/// fallback for unsupported languages or when the AST yields nothing.
pub fn extract_raw_items(file: &IngestedFile, content: &str) -> Vec<RawItem> {
    if let Some(items) = ast::parse_items(content, file.language, &file.rel_path) {
        if !items.is_empty() {
            return items;
        }
    }
    match file.language {
        Language::Rust => rust_lang::extract(content),
        Language::TypeScript => ts_lang::extract(content),
        Language::Go => go_lang::extract(content),
        Language::Python | Language::Java | Language::Cpp | Language::C | Language::Solidity => {
            generic_extract(content)
        }
        Language::Other => Vec::new(),
    }
}

/// Generic extractor for languages without a dedicated module:
/// `class|struct|interface|enum|def|fn|func NAME`.
fn generic_extract(content: &str) -> Vec<RawItem> {
    let re = regex::Regex::new(
        r"(?m)^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?(?:export\s+)?(?:default\s+)?(class|struct|interface|enum|trait|type|def|fn|func|function)\s+([A-Za-z_][A-Za-z0-9_]*)",
    )
    .unwrap();
    re.captures_iter(content)
        .filter_map(|c| {
            let kind = match &c[1] {
                "class" => ItemKind::Class,
                "struct" => ItemKind::Struct,
                "interface" | "trait" => ItemKind::Interface,
                "enum" => ItemKind::Enum,
                "type" => ItemKind::TypeAlias,
                "def" | "fn" | "func" | "function" => ItemKind::Function,
                _ => ItemKind::Other,
            };
            Some(RawItem {
                name: c[2].to_string(),
                kind,
                signature: c[0].trim().to_string(),
            })
        })
        .collect()
}

/// Total external dependencies declared across all manifests in the repo.
pub fn count_dependencies(files: &[IngestedFile]) -> usize {
    files
        .iter()
        .filter(|f| f.language == Language::Other)
        .map(|f| match f.content() {
            Ok(c) => count_manifest_deps(&c, &f.rel_path),
            Err(_) => 0,
        })
        .sum()
}

fn count_manifest_deps(content: &str, path: &str) -> usize {
    let name = path.rsplit('/').next().unwrap_or(path);
    match name {
        "Cargo.toml" => content
            .lines()
            .skip_while(|l| !l.trim().eq("[dependencies]"))
            .skip(1)
            .take_while(|l| !l.trim_start().starts_with('['))
            .filter(|l| {
                let t = l.trim();
                !t.is_empty() && !t.starts_with('#')
            })
            .count(),
        "package.json" => {
            serde_json::from_str::<serde_json::Value>(content)
                .ok()
                .map(|v| {
                    ["dependencies", "devDependencies"]
                        .iter()
                        .map(|k| v.get(k).and_then(|d| d.as_object()).map_or(0, |o| o.len()))
                        .sum::<usize>()
                })
                .unwrap_or(0)
        }
        "go.mod" => content
            .lines()
            .filter(|l| {
                let t = l.trim();
                !t.is_empty() && !t.starts_with("//") && !t.starts_with("module") && !t.starts_with("go ") && !t.starts_with("require (") && t != ")"
            })
            .filter(|l| l.contains(" v") || l.trim_start().chars().next().is_some_and(|c| c.is_alphanumeric()))
            .count()
            .min(200),
        _ => content
            .lines()
            .filter(|l| {
                let t = l.trim();
                !t.is_empty() && !t.starts_with('#') && !t.starts_with('[')
            })
            .count()
            .min(200),
    }
}

/// Extract all invariants from an ingested repo.
pub fn extract_repo(files: &[IngestedFile]) -> Vec<Invariant> {
    let dep_count = count_dependencies(files);
    let mut out = Vec::new();
    let t_metrics = std::time::Instant::now();
    let mut metrics_total = std::time::Duration::ZERO;
    let mut raw_total = std::time::Duration::ZERO;
    let mut n_metrics = 0usize;
    let mut n_raw = 0usize;

    for file in files {
        if file.language == Language::Other {
            continue;
        }
        let Ok(content) = file.content() else { continue };
        if n_metrics % 200 == 0 {
            eprintln!("[extractor] ...{} {}", n_metrics, file.rel_path);
        }
        let tm = std::time::Instant::now();
        let mut metrics = file_metrics(file, &content);
        let tr = std::time::Instant::now();
        let raw = extract_raw_items(file, &content);
        let te = std::time::Instant::now();
        if te.duration_since(tm) > std::time::Duration::from_millis(300) {
            eprintln!("[extractor] SLOW {:?} {}", te.duration_since(tm), file.rel_path);
        }
        metrics_total += tr.duration_since(tm);
        raw_total += te.duration_since(tr);
        n_metrics += 1;
        n_raw += raw.len();
        metrics.items_in_file = raw.len();
        metrics.dependency_count = dep_count;
        let novelty = invariants::obviousness_score(&metrics);

        for item in raw {
            let keywords = invariants::keywords_of(&item.name);
            let layer = dual_track::classify_layer_pub(&item.name, &file.rel_path, &item.signature);
            out.push(Invariant {
                id: format!("{}:{}:{}", lang_tag(file.language), file.rel_path, item.name),
                name: item.name,
                kind: item.kind,
                file: file.rel_path.clone(),
                language: file.language,
                signature: item.signature,
                keywords,
                vector: metrics.clone(),
                novelty_score: novelty,
                layer,
            });
        }
    }

    eprintln!(
        "[extractor] files={} metrics={:?} raw_items={:?} items={}",
        n_metrics, metrics_total, raw_total, n_raw
    );
    let _ = t_metrics;
    out
}

fn lang_tag(lang: Language) -> &'static str {
    match lang {
        Language::Rust => "rust",
        Language::TypeScript => "ts",
        Language::Go => "go",
        Language::Python => "py",
        Language::Java => "jvm",
        Language::Cpp => "cpp",
        Language::C => "c",
        Language::Solidity => "sol",
        Language::Other => "misc",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ingest::Language;
    use sha2::{Digest, Sha256};
    use std::path::PathBuf;

    fn fake_file(lang: Language, content: &str) -> IngestedFile {
        let mut h = [0u8; 32];
        h.copy_from_slice(&Sha256::digest(content.as_bytes()));
        IngestedFile {
            path: PathBuf::from("test"),
            rel_path: "src/test".to_string(),
            language: lang,
            content_hash: h,
            size_bytes: content.len() as u64,
        }
    }

    #[test]
    fn extracts_rust_items() {
        let src = r#"
pub struct Engine { x: u32 }
pub trait Predictor { fn predict(&self); }
pub async fn run_pipeline() {}
fn private_helper() {}
"#;
        let items = rust_lang::extract(src);
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"Engine"));
        assert!(names.contains(&"Predictor"));
        assert!(names.contains(&"run_pipeline"));
        assert!(!names.contains(&"private_helper"));
    }

    #[test]
    fn extracts_ts_items() {
        let src = r#"
export interface Config { a: number }
export class Runner {}
export function helper() {}
const internal = 1;
"#;
        let items = ts_lang::extract(src);
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"Config"));
        assert!(names.contains(&"Runner"));
        assert!(names.contains(&"helper"));
    }

    #[test]
    fn extracts_go_items() {
        let src = "package main\n\ntype Server struct{}\n\nfunc (s *Server) Start() {}\nfunc main() {}\n";
        let items = go_lang::extract(src);
        assert!(items.iter().any(|i| i.name == "Server"));
        assert!(items.iter().any(|i| i.name == "Start"));
    }

    #[test]
    fn metrics_count_crypto_and_concurrency() {
        let src = "pub fn f() { tokio::spawn(async { sha256::digest(b\"\") }); unsafe {} }";
        let f = fake_file(Language::Rust, src);
        let m = file_metrics(&f, src);
        assert!(m.crypto_refs >= 1);
        assert!(m.concurrency_refs >= 1);
        assert!(m.unsafe_blocks >= 1);
        assert!(m.async_blocks >= 1);
    }
}
