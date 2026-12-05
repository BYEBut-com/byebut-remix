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
use invariants::{Invariant, ItemKind, SingularityVector};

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
    "sha256", "sha2", "sha1", "sha512", "md5", "blake", "keccak", "aes", "hmac", "ed25519", "rsa",
    "ecdsa", "encrypt", "decrypt", "sign", "verify", "digest", "bcrypt", "argon", "pbkdf", "hkdf",
    "merkle", "cipher", "nonce",
];

/// Concurrency primitive references counted toward singularity.
pub const CONCURRENCY_TERMS: &[&str] = &[
    "tokio",
    "spawn",
    "mutex",
    "rwlock",
    "semaphore",
    "mpsc",
    "channel",
    "atomic",
    "thread",
    "rayon",
    "async_runtime",
    "goroutine",
    "go func",
    "synchronized",
    "concurrent",
    "parallel",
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
        Language::Python
        | Language::Java
        | Language::Kotlin
        | Language::CSharp
        | Language::Php
        | Language::Cpp
        | Language::C
        | Language::Solidity => generic_extract(content),
        Language::Other => Vec::new(),
    }
}

/// Generic extractor for languages without a dedicated module:
/// `class|struct|interface|enum|def|fn|func|function|fun NAME`, plus
/// C-family-style method declarations (`public static int compute(...)`).
fn generic_extract(content: &str) -> Vec<RawItem> {
    // Declaration regex: line-start, optional modifiers, then a declaration
    // keyword + name. Covers class/struct/interface/enum/fn/func/function/
    // fun/sub/dim across Kotlin, C#, PHP, Python, VB, etc.
    let decl_re = regex::Regex::new(
        r"(?m)^\s*(?:(?:public|private|protected|internal|static|async|unsafe|export|default|final|abstract|virtual|override|sealed|partial|extern|synchronized|open|friend|readonly|inline|constexpr|const|volatile|new|suspend|data|inner|companion|tailrec|operator|infix|out|vararg|noinline|crossinline|reified|external|global|pub|crate|fn|func|function|fun|class|struct|interface|enum|trait|type|def|defn|procedure|subroutine|alias|record|union|impl|extension|protocol|object|init|constructor|destructor|namespace|module|file|expect|actual|typealias|required|convenience|lazy|weak|unowned|indirect|dynamic|optional|implicitly|isolated|nonisolated|distributed|actor|borrowing|consuming|sending|shared|mustinherit|mustoverride|overridable|overloads|shadows|withevents|addhandler|removehandler|raiseevent|preserve|strict|option|on|handles|implements|inherits|import|package|using|foreach|nameof|sizeof|typeof|checked|unchecked|lock|fixed|when|catch|finally|throw|throws|raise|yield|lambda|defer|go|select|chan|map|fallthrough|var|val|let|dim|sub|set|get|const|static|final|abstract|synchronized|native|strictfp|transient|mutable|register|thread_local|noexcept|try|break|continue|return|if|else|do|case|for|while|switch|with|as|is|in|of|by|to|from|and|or|not|new|this|self|super|base|void|null|nil|true|false|yes|no|on|off|some|any|all|each|where|select|join|let|into|onto|upon|over|under|above|below|before|after|during|within|without|between|among|through|across|around|about|against|along|among|around|at|by|for|from|in|into|of|off|on|onto|out|over|past|to|toward|towards|under|until|up|upon|with|within|without|dim|const|let|var|val|set|get|sub|fn|func|function|fun|def|class|struct|enum|interface|trait|type|alias|record|union|impl|extension|protocol|object|init|constructor|destructor|namespace|module|file|expect|actual|typealias|required|convenience|lazy|weak|unowned|indirect|dynamic|optional|implicitly|isolated|nonisolated|distributed|actor|borrowing|consuming|sending|shared|mustinherit|mustoverride|overridable|overloads|shadows|withevents|addhandler|removehandler|raiseevent|preserve|strict|option|on|handles|implements|inherits)\b[\w.<>\[\],?*&]*\s+)*(class|struct|interface|enum|trait|type|def|fn|func|function|fun|sub|dim|record|union|protocol|extension|alias|procedure|subroutine|object|init|constructor|destructor)\s+([A-Za-z_][A-Za-z0-9_]*)",
    )
    .unwrap();
    let mut out: Vec<RawItem> = decl_re
        .captures_iter(content)
        .filter_map(|c| {
            let kind = match &c[1] {
                "class" | "object" => ItemKind::Class,
                "struct" | "record" | "union" => ItemKind::Struct,
                "interface" | "trait" | "protocol" | "extension" => ItemKind::Interface,
                "enum" => ItemKind::Enum,
                "type" | "alias" | "typealias" => ItemKind::TypeAlias,
                _ => ItemKind::Function,
            };
            Some(RawItem {
                name: c[2].to_string(),
                kind,
                signature: c[0].trim().to_string(),
            })
        })
        .collect();

    // C-family-style methods: `public static async Task<Foo> Bar(...) {`
    // Modifier/type prefix then identifier then `(`. Excludes control keywords.
    let method_re = regex::Regex::new(
        r"(?m)^\s*(?:(?:public|private|protected|internal|static|async|virtual|override|sealed|abstract|partial|extern|unsafe|new|final|synchronized|open|friend|readonly|inline|constexpr|const|volatile|external|global|shared|mustinherit|mustoverride|overridable|overloads|shadows|withevents|addhandler|removehandler|raiseevent|preserve|strict|option|on|handles|implements|inherits|namespace|module|file|expect|actual|package|isolated|nonisolated|distributed|actor|borrowing|consuming|sending|unowned|weak|lazy|dynamic|optional|implicitly|required|convenience|indirect|consteval|constinit|thread_local|noexcept|strictfp|transient|mutable|register|native)[\w.<>\[\],?*&]*\s+)*[A-Za-z_][\w.<>\[\],?*&]*\s+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*(?:const\s*)?(?:noexcept\s*)?(?:->\s*[\w.<>\[\],?*&]+\s*)?\{?\s*$",
    )
    .unwrap();
    const CONTROL: &[&str] = &[
        "if",
        "for",
        "while",
        "switch",
        "catch",
        "using",
        "lock",
        "return",
        "sizeof",
        "typeof",
        "nameof",
        "checked",
        "unchecked",
        "fixed",
        "else",
        "do",
        "case",
        "foreach",
        "when",
        "until",
        "loop",
        "with",
        "select",
        "where",
        "from",
        "join",
        "let",
        "yield",
        "throw",
        "new",
        "delete",
        "goto",
        "break",
        "continue",
        "try",
        "finally",
        "synchronized",
    ];
    for caps in method_re.captures_iter(content) {
        let name = caps[1].to_string();
        if CONTROL.contains(&name.as_str()) {
            continue;
        }
        if out.iter().any(|i| i.name == name) {
            continue;
        }
        out.push(RawItem {
            name,
            kind: ItemKind::Function,
            signature: caps[0].trim().to_string(),
        });
    }
    out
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
        "package.json" => serde_json::from_str::<serde_json::Value>(content)
            .ok()
            .map(|v| {
                ["dependencies", "devDependencies"]
                    .iter()
                    .map(|k| v.get(k).and_then(|d| d.as_object()).map_or(0, |o| o.len()))
                    .sum::<usize>()
            })
            .unwrap_or(0),
        "go.mod" => content
            .lines()
            .filter(|l| {
                let t = l.trim();
                !t.is_empty()
                    && !t.starts_with("//")
                    && !t.starts_with("module")
                    && !t.starts_with("go ")
                    && !t.starts_with("require (")
                    && t != ")"
            })
            .filter(|l| {
                l.contains(" v")
                    || l.trim_start()
                        .chars()
                        .next()
                        .is_some_and(|c| c.is_alphanumeric())
            })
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

/// Extract the doc-comment block immediately preceding `signature`'s line.
/// Walks upward over contiguous comment lines (`//`, `///`, `//!`, `*`, `#`,
/// `/*`, `*/`), strips markers, caps at 8 lines / 600 chars.
fn doc_comment_before(content: &str, signature: &str) -> Option<String> {
    let sig_trim = signature.trim();
    if sig_trim.is_empty() {
        return None;
    }
    let lines: Vec<&str> = content.lines().collect();
    // Locate the item's line: exact trimmed match, else `contains` fallback.
    let idx = lines
        .iter()
        .position(|l| l.trim() == sig_trim)
        .or_else(|| lines.iter().position(|l| l.trim().starts_with(sig_trim)))?;
    let mut collected: Vec<String> = Vec::new();
    let mut i = idx;
    while i > 0 && collected.len() < 8 {
        i -= 1;
        let t = lines[i].trim();
        let stripped = if let Some(rest) = t.strip_prefix("///") {
            rest.trim()
        } else if let Some(rest) = t.strip_prefix("//!") {
            rest.trim()
        } else if let Some(rest) = t.strip_prefix("//") {
            rest.trim()
        } else if let Some(rest) = t.strip_prefix('*') {
            rest.trim()
        } else if t.starts_with('#') && !t.starts_with("#[") && !t.starts_with("#!") {
            // Python/shell comment — but NOT Rust attributes like #[derive].
            t[1..].trim()
        } else if t == "/*" || t == "*/" || t.starts_with("/*") || t.ends_with("*/") {
            t.trim_matches(|c| c == '/' || c == '*')
        } else {
            break;
        };
        if !stripped.is_empty() {
            collected.push(stripped.to_string());
        }
        if t.starts_with("/*") {
            break; // reached the top of a block comment
        }
    }
    if collected.is_empty() {
        return None;
    }
    collected.reverse();
    let joined = collected.join(" ");
    Some(joined.chars().take(600).collect())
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
        let Ok(content) = file.content() else {
            continue;
        };
        if n_metrics.is_multiple_of(200) {
            eprintln!("[extractor] ...{} {}", n_metrics, file.rel_path);
        }
        let tm = std::time::Instant::now();
        let mut metrics = file_metrics(file, &content);
        let tr = std::time::Instant::now();
        let raw = extract_raw_items(file, &content);
        let te = std::time::Instant::now();
        if te.duration_since(tm) > std::time::Duration::from_millis(300) {
            eprintln!(
                "[extractor] SLOW {:?} {}",
                te.duration_since(tm),
                file.rel_path
            );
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
            let doc = doc_comment_before(&content, &item.signature);
            out.push(Invariant {
                id: format!(
                    "{}:{}:{}",
                    lang_tag(file.language),
                    file.rel_path,
                    item.name
                ),
                name: item.name,
                kind: item.kind,
                file: file.rel_path.clone(),
                language: file.language,
                signature: item.signature,
                keywords,
                vector: metrics.clone(),
                novelty_score: novelty,
                layer,
                doc,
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
        Language::Kotlin => "kt",
        Language::CSharp => "cs",
        Language::Php => "php",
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
        let src =
            "package main\n\ntype Server struct{}\n\nfunc (s *Server) Start() {}\nfunc main() {}\n";
        let items = go_lang::extract(src);
        assert!(items.iter().any(|i| i.name == "Server"));
        assert!(items.iter().any(|i| i.name == "Start"));
    }

    #[test]
    fn generic_extract_covers_kotlin_csharp_php() {
        let kt = "package demo\n\nclass RepairPolicy {\n    fun gate(req: Request): Decision {\n        return decide(req)\n    }\n}\n\ninterface Guardian {\n    fun restart(id: String)\n}\n";
        let items = generic_extract(kt);
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"RepairPolicy"));
        assert!(names.contains(&"Guardian"));
        assert!(names.contains(&"gate"));
        assert!(names.contains(&"restart"));

        let cs = "namespace Demo;\n\npublic class Guardian {\n    public async Task<Decision> GateAsync(Request req) {\n        return await Decide(req);\n    }\n}\n\npublic interface IPolicy {\n    Task<Decision> Classify(Request r);\n}\n";
        let items = generic_extract(cs);
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"Guardian"));
        assert!(names.contains(&"IPolicy"));
        assert!(names.contains(&"GateAsync"));

        let php = "<?php\n\nclass RepairPolicy {\n    public function gate($req) {\n        return $this->decide($req);\n    }\n}\n\ninterface GuardianInterface {\n    public function restart($id);\n}\n\nfunction helper_fn($x) { return $x; }\n";
        let items = generic_extract(php);
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"RepairPolicy"));
        assert!(names.contains(&"GuardianInterface"));
        assert!(names.contains(&"gate"));
        assert!(names.contains(&"helper_fn"));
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
