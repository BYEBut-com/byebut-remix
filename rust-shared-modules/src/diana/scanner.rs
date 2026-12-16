//! DIANA Debt Scanner - AST & Semantic Pattern Analysis
//!
//! Scans codebases across Rust, TypeScript/JavaScript, Python, and SQL
//! to detect debt markers (TODO, FIXME, HACK, BUG) and code anti-patterns
//! (unwraps, panics, sync I/O, bare excepts, type bypasses).

use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

/// Type of technical debt detected by the scanner
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DebtType {
    Todo,
    Fixme,
    Hack,
    Bug,
    Xxx,
    Deprecated,
    UnwrapPanic,
    UnsafeBlock,
    SyncIoInAsync,
    TypeBypassAny,
    DangerousEval,
    BareExcept,
    WildcardImport,
    LeftoverDebug,
    Custom(String),
}

impl DebtType {
    pub fn as_str(&self) -> &str {
        match self {
            Self::Todo => "TODO",
            Self::Fixme => "FIXME",
            Self::Hack => "HACK",
            Self::Bug => "BUG",
            Self::Xxx => "XXX",
            Self::Deprecated => "DEPRECATED",
            Self::UnwrapPanic => "UNWRAP_PANIC",
            Self::UnsafeBlock => "UNSAFE_BLOCK",
            Self::SyncIoInAsync => "SYNC_IO_IN_ASYNC",
            Self::TypeBypassAny => "TYPE_BYPASS_ANY",
            Self::DangerousEval => "DANGEROUS_EVAL",
            Self::BareExcept => "BARE_EXCEPT",
            Self::WildcardImport => "WILDCARD_IMPORT",
            Self::LeftoverDebug => "LEFTOVER_DEBUG",
            Self::Custom(s) => s.as_str(),
        }
    }
}

/// A single detected debt item
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtItem {
    pub id: String,
    pub debt_type: DebtType,
    pub file_path: String,
    pub line_number: usize,
    pub column: usize,
    pub line_content: String,
    pub snippet: String,
    pub message: String,
    pub language: String,
}

/// Configuration options for the DIANA scanner
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScannerConfig {
    pub max_files: usize,
    pub max_file_size_bytes: u64,
    pub excluded_dirs: Vec<String>,
    pub included_extensions: Vec<String>,
    pub scan_anti_patterns: bool,
}

impl Default for ScannerConfig {
    fn default() -> Self {
        Self {
            max_files: 10_000,
            max_file_size_bytes: 2 * 1024 * 1024, // 2MB
            excluded_dirs: vec![
                "node_modules".to_string(),
                "target".to_string(),
                ".git".to_string(),
                "dist".to_string(),
                "build".to_string(),
                ".next".to_string(),
                "coverage".to_string(),
                ".turbo".to_string(),
                "tmp".to_string(),
                "tests".to_string(),
                "test".to_string(),
                "__tests__".to_string(),
                "__mocks__".to_string(),
                "e2e".to_string(),
                "benches".to_string(),
                "bench".to_string(),
            ],
            included_extensions: vec![
                "rs".to_string(),
                "ts".to_string(),
                "tsx".to_string(),
                "js".to_string(),
                "jsx".to_string(),
                "py".to_string(),
                "sql".to_string(),
            ],
            scan_anti_patterns: true,
        }
    }
}

/// Core scanner implementation
pub struct DebtScanner {
    config: ScannerConfig,
    todo_regex: Regex,
    fixme_regex: Regex,
    hack_regex: Regex,
    bug_regex: Regex,
    xxx_regex: Regex,
    deprecated_regex: Regex,
    rust_unwrap_regex: Regex,
    rust_panic_regex: Regex,
    js_sync_io_regex: Regex,
    js_any_regex: Regex,
    js_eval_regex: Regex,
    py_bare_except_regex: Regex,
}

impl DebtScanner {
    pub fn new(config: ScannerConfig) -> Self {
        Self {
            todo_regex: Regex::new(r"(?i)(?://|#|/\*|--)\s*TODO(?::|\s+)(.*)").expect("todo_regex: Regex::new(r'(?i)(?://|#|/\\*|--)\\s*TODO(?::|\\s+) must succeed"),
            fixme_regex: Regex::new(r"(?i)(?://|#|/\*|--)\s*FIXME(?::|\s+)(.*)").expect("fixme_regex: Regex::new(r'(?i)(?://|#|/\\*|--)\\s*FIXME(?::|\\s must succeed"),
            hack_regex: Regex::new(r"(?i)(?://|#|/\*|--)\s*HACK(?::|\s+)(.*)").expect("hack_regex: Regex::new(r'(?i)(?://|#|/\\*|--)\\s*HACK(?::|\\s+) must succeed"),
            bug_regex: Regex::new(r"(?i)(?://|#|/\*|--)\s*BUG(?::|\s+)(.*)").expect("bug_regex: Regex::new(r'(?i)(?://|#|/\\*|--)\\s*BUG(?::|\\s+)(. must succeed"),
            xxx_regex: Regex::new(r"(?i)(?://|#|/\*|--)\s*XXX(?::|\s+)(.*)").expect("xxx_regex: Regex::new(r'(?i)(?://|#|/\\*|--)\\s*XXX(?::|\\s+)(. must succeed"),
            deprecated_regex: Regex::new(
                r"(?i)(?://|#|/\*|--)\s*(?:DEPRECATED|@deprecated)(?::|\s+)(.*)",
            )
            .expect("value must succeed"),
            rust_unwrap_regex: Regex::new(r"\.unwrap\(\)").expect("rust_unwrap_regex: Regex::new(r'\\.unwrap\\(\\)') must succeed"),
            rust_panic_regex: Regex::new(r"\b(?:panic!|todo!|unimplemented!)\(").expect("r'\\b(?:panic!|todo!|unimplemented!)\\(') must succeed"),
            js_sync_io_regex: Regex::new(r"\b(?:readFileSync|writeFileSync|existsSync|execSync)\(")
                .expect("value must succeed"),
            js_any_regex: Regex::new(r":\s*any\b|as\s+any\b").expect("js_any_regex: Regex::new(r':\\s*any\\b|as\\s+any\\b') must succeed"),
            js_eval_regex: Regex::new(r"\beval\(|\bnew\s+Function\(").expect("|\\bnew\\s+Function\\(') must succeed"),
            py_bare_except_regex: Regex::new(r"^\s*except\s*:").expect("py_bare_except_regex: Regex::new(r'^\\s*except\\s*:') must succeed"),
            config,
        }
    }

    /// Scan a single file content and return detected debt items
    pub fn scan_content(&self, file_path: &str, content: &str) -> Vec<DebtItem> {
        let mut items = Vec::new();
        let lines: Vec<&str> = content.lines().collect();
        let ext = Path::new(file_path)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase();

        let language = match ext.as_str() {
            "rs" => "rust",
            "ts" | "tsx" => "typescript",
            "js" | "jsx" => "javascript",
            "py" => "python",
            "sql" => "sql",
            _ => "unknown",
        };

        // Mask string-literal contents so anti-pattern regexes don't match
        // `.unwrap()`, `unsafe {`, `TODO`, etc. inside test fixtures or docs.
        // Positions/newlines are preserved, so line numbers stay exact.
        let masked = mask_non_code(content, language);
        let masked_lines: Vec<&str> = masked.lines().collect();
        let test_mask = test_region_mask(&lines, &masked_lines, file_path, language);

        for (idx, line) in lines.iter().enumerate() {
            let line_num = idx + 1;
            let scan_line = masked_lines.get(idx).copied().unwrap_or(line);
            let trimmed = scan_line.trim();

            // 1. Comment marker checks
            if let Some(cap) = self.todo_regex.captures(trimmed) {
                let msg = cap
                    .get(1)
                    .map(|m| m.as_str().trim())
                    .unwrap_or("Unaddressed TODO");
                items.push(self.create_item(
                    DebtType::Todo,
                    file_path,
                    line_num,
                    line,
                    &lines,
                    idx,
                    msg,
                    language,
                ));
            } else if let Some(cap) = self.fixme_regex.captures(trimmed) {
                let msg = cap
                    .get(1)
                    .map(|m| m.as_str().trim())
                    .unwrap_or("Known fixme issue");
                items.push(self.create_item(
                    DebtType::Fixme,
                    file_path,
                    line_num,
                    line,
                    &lines,
                    idx,
                    msg,
                    language,
                ));
            } else if let Some(cap) = self.hack_regex.captures(trimmed) {
                let msg = cap
                    .get(1)
                    .map(|m| m.as_str().trim())
                    .unwrap_or("Temporary hack");
                items.push(self.create_item(
                    DebtType::Hack,
                    file_path,
                    line_num,
                    line,
                    &lines,
                    idx,
                    msg,
                    language,
                ));
            } else if let Some(cap) = self.bug_regex.captures(trimmed) {
                let msg = cap
                    .get(1)
                    .map(|m| m.as_str().trim())
                    .unwrap_or("Documented bug");
                items.push(self.create_item(
                    DebtType::Bug,
                    file_path,
                    line_num,
                    line,
                    &lines,
                    idx,
                    msg,
                    language,
                ));
            } else if let Some(cap) = self.xxx_regex.captures(trimmed) {
                let msg = cap
                    .get(1)
                    .map(|m| m.as_str().trim())
                    .unwrap_or("Attention required (XXX)");
                items.push(self.create_item(
                    DebtType::Xxx,
                    file_path,
                    line_num,
                    line,
                    &lines,
                    idx,
                    msg,
                    language,
                ));
            } else if let Some(cap) = self.deprecated_regex.captures(trimmed) {
                let msg = cap
                    .get(1)
                    .map(|m| m.as_str().trim())
                    .unwrap_or("Deprecated code usage");
                items.push(self.create_item(
                    DebtType::Deprecated,
                    file_path,
                    line_num,
                    line,
                    &lines,
                    idx,
                    msg,
                    language,
                ));
            }

            // 2. Anti-pattern checks (when enabled)
            // En regiones de test (#[cfg(test)], def test_*, *.test.ts, etc.)
            // unwrap/expect/panic son idiomáticos — no son deuda de producción.
            if self.config.scan_anti_patterns && !test_mask[idx] {
                match language {
                    "rust" => {
                        // Skip comments
                        if !trimmed.starts_with("//") && !trimmed.starts_with("/*") {
                            if self.rust_unwrap_regex.is_match(trimmed)
                                && !file_path.contains("test")
                            {
                                items.push(self.create_item(
                                    DebtType::UnwrapPanic,
                                    file_path,
                                    line_num,
                                    line,
                                    &lines,
                                    idx,
                                    "Direct unwrap() can trigger runtime panic in production",
                                    language,
                                ));
                            }
                            if self.rust_panic_regex.is_match(trimmed)
                                && !file_path.contains("test")
                            {
                                items.push(self.create_item(
                                    DebtType::UnwrapPanic,
                                    file_path,
                                    line_num,
                                    line,
                                    &lines,
                                    idx,
                                    "Explicit panic!/todo!/unimplemented! invocation in non-test code",
                                    language,
                                ));
                            }
                            if trimmed.contains("unsafe {") || trimmed.starts_with("unsafe fn") {
                                items.push(self.create_item(
                                    DebtType::UnsafeBlock,
                                    file_path,
                                    line_num,
                                    line,
                                    &lines,
                                    idx,
                                    "Unsafe block requires memory safety verification and isolation",
                                    language,
                                ));
                            }
                        }
                    }
                    "typescript" | "javascript" => {
                        if !trimmed.starts_with("//")
                            && !trimmed.starts_with("/*")
                            && !trimmed.starts_with('*')
                        {
                            if self.js_sync_io_regex.is_match(trimmed)
                                && !file_path.contains("test")
                                && !file_path.contains("scripts")
                            {
                                items.push(self.create_item(
                                    DebtType::SyncIoInAsync,
                                    file_path,
                                    line_num,
                                    line,
                                    &lines,
                                    idx,
                                    "Synchronous file I/O blocks the Node.js event loop",
                                    language,
                                ));
                            }
                            if language == "typescript" && self.js_any_regex.is_match(trimmed) {
                                items.push(self.create_item(
                                    DebtType::TypeBypassAny,
                                    file_path,
                                    line_num,
                                    line,
                                    &lines,
                                    idx,
                                    "Usage of 'any' bypasses compile-time TypeScript type safety",
                                    language,
                                ));
                            }
                            if self.js_eval_regex.is_match(trimmed) {
                                items.push(self.create_item(
                                    DebtType::DangerousEval,
                                    file_path,
                                    line_num,
                                    line,
                                    &lines,
                                    idx,
                                    "Dynamic eval() or Function constructor introduces severe code-injection vulnerability",
                                    language,
                                ));
                            }
                        }
                    }
                    "python" if !trimmed.starts_with('#') => {
                        if self.py_bare_except_regex.is_match(scan_line) {
                            items.push(self.create_item(
                                    DebtType::BareExcept,
                                    file_path,
                                    line_num,
                                    line,
                                    &lines,
                                    idx,
                                    "Bare except catches SystemExit and KeyboardInterrupt, masking fatal crashes",
                                    language,
                                ));
                        }
                        if trimmed.starts_with("from ") && trimmed.contains(" import *") {
                            items.push(self.create_item(
                                    DebtType::WildcardImport,
                                    file_path,
                                    line_num,
                                    line,
                                    &lines,
                                    idx,
                                    "Wildcard import pollutes module namespace and obscures dependencies",
                                    language,
                                ));
                        }
                    }
                    _ => {}
                }
            }
        }

        items
    }

    /// Scan an entire directory tree
    pub fn scan_directory<P: AsRef<Path>>(&self, root: P) -> Vec<DebtItem> {
        let mut results = Vec::new();
        let excluded_set: HashSet<&str> = self
            .config
            .excluded_dirs
            .iter()
            .map(|s| s.as_str())
            .collect();
        let ext_set: HashSet<&str> = self
            .config
            .included_extensions
            .iter()
            .map(|s| s.as_str())
            .collect();

        let walker = WalkDir::new(root)
            .follow_links(false)
            .into_iter()
            .filter_entry(|e| {
                if e.file_type().is_dir() {
                    let name = e.file_name().to_string_lossy();
                    !excluded_set.contains(name.as_ref())
                } else {
                    true
                }
            });

        let mut files_scanned = 0;
        for entry in walker.filter_map(|e| e.ok()) {
            if files_scanned >= self.config.max_files {
                break;
            }
            if !entry.file_type().is_file() {
                continue;
            }

            let path = entry.path();
            let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("");
            if !ext_set.contains(ext) {
                continue;
            }

            if let Ok(metadata) = entry.metadata() {
                if metadata.len() > self.config.max_file_size_bytes {
                    continue;
                }
            }

            if let Ok(content) = fs::read_to_string(path) {
                files_scanned += 1;
                let path_str = path.to_string_lossy();
                let file_items = self.scan_content(&path_str, &content);
                results.extend(file_items);
            }
        }

        results
    }

    fn create_item(
        &self,
        debt_type: DebtType,
        file_path: &str,
        line_number: usize,
        line: &str,
        all_lines: &[&str],
        line_idx: usize,
        message: &str,
        language: &str,
    ) -> DebtItem {
        let start_idx = line_idx.saturating_sub(2);
        let end_idx = (line_idx + 3).min(all_lines.len());
        let snippet = all_lines[start_idx..end_idx].join("\n");

        let normalized_path = file_path.replace('\\', "/");
        let id_raw = format!(
            "{}:{}:{}:{}",
            debt_type.as_str(),
            normalized_path,
            line_number,
            message
        );
        let mut hasher = blake3::Hasher::new();
        hasher.update(id_raw.as_bytes());
        let id = format!("debt-{}", &hasher.finalize().to_hex()[..16]);

        DebtItem {
            id,
            debt_type,
            file_path: normalized_path,
            line_number,
            column: line.find(|c: char| !c.is_whitespace()).unwrap_or(0) + 1,
            line_content: line.to_string(),
            snippet,
            message: message.to_string(),
            language: language.to_string(),
        }
    }
}

/// Mask the contents of string literals with spaces, preserving byte
/// positions and newlines so line numbers stay exact.
///
/// Comments are tracked (but not masked) so quotes inside `//`, `#`,
/// `/* */`, `--` comments don't corrupt string state. Rust raw strings
/// (`r#"..."#`), Python triple-quoted strings, and Rust char literals
/// (vs lifetimes) are handled. JS template literals are masked whole —
/// `${}` contents are rare carriers of debt patterns.
fn mask_non_code(content: &str, language: &str) -> String {
    #[derive(Clone, Copy, PartialEq)]
    enum State {
        Normal,
        LineComment,
        BlockComment {
            depth: u32,
        },
        Str {
            quote: char,
            triple: bool,
            raw: bool,
            hashes: usize,
        },
    }

    let chars: Vec<char> = content.chars().collect();
    let n = chars.len();
    let mut out = String::with_capacity(content.len());
    let mut i = 0usize;
    let mut state = State::Normal;

    let line_comment = match language {
        "rust" | "typescript" | "javascript" => "//",
        "python" => "#",
        "sql" => "--",
        _ => "",
    };
    let block_comments = matches!(language, "rust" | "typescript" | "javascript" | "sql");
    let nested_blocks = language == "rust";
    let triple_strings = language == "python";
    let raw_strings = language == "rust";

    while i < n {
        let c = chars[i];
        match state {
            State::Normal => {
                // Line comment — el marcador puede ser de 1 char ('#' en
                // python) o 2 ('//', '--'). nth(1) sobre marcador de 1 char
                // devolvía None → unwrap panic (DebtTrackerAgent caía al
                // escanear device-agent/*.py, 2026-12-01).
                let lc: Vec<char> = line_comment.chars().collect();
                if !lc.is_empty()
                    && c == lc[0]
                    && (lc.len() == 1 || (i + 1 < n && chars[i + 1] == lc[1]))
                {
                    out.push(c);
                    if lc.len() > 1 {
                        out.push(chars[i + 1]);
                        i += 2;
                    } else {
                        i += 1;
                    }
                    state = State::LineComment;
                    continue;
                }
                // Block comment
                if block_comments && c == '/' && i + 1 < n && chars[i + 1] == '*' {
                    out.push(c);
                    out.push('*');
                    i += 2;
                    state = State::BlockComment { depth: 1 };
                    continue;
                }
                // Rust raw string: r#*"..."#*  (also catches br"..." via the r)
                if raw_strings && c == 'r' {
                    let mut j = i + 1;
                    let mut hashes = 0usize;
                    while j < n && chars[j] == '#' {
                        hashes += 1;
                        j += 1;
                    }
                    if j < n && chars[j] == '"' {
                        out.push(' ');
                        out.push(' ');
                        for _ in 0..hashes {
                            out.push(' ');
                        }
                        i = j + 1;
                        state = State::Str {
                            quote: '"',
                            triple: false,
                            raw: true,
                            hashes,
                        };
                        continue;
                    }
                }
                // Rust char literal vs lifetime: 'x', '\n', '\'' — else lifetime
                if language == "rust" && c == '\'' {
                    let is_char = if i + 2 < n && chars[i + 2] == '\'' {
                        true // 'x'
                    } else if i + 1 < n && chars[i + 1] == '\\' {
                        // '\<esc>' — find closing ' within ~12 chars
                        let mut j = i + 2;
                        let mut found = false;
                        while j < n && j <= i + 12 {
                            if chars[j] == '\'' {
                                found = true;
                                break;
                            }
                            j += 1;
                        }
                        found
                    } else {
                        false
                    };
                    if is_char {
                        // copy the char literal verbatim (single char can't hold patterns)
                        out.push(c);
                        i += 1;
                        while i < n && chars[i] != '\'' {
                            out.push(chars[i]);
                            i += 1;
                        }
                        if i < n {
                            out.push(chars[i]);
                            i += 1;
                        }
                        continue;
                    }
                }
                // String literal start
                if c == '"' || c == '\'' || (language != "python" && c == '`') {
                    let mut triple = false;
                    let mut end = i + 1;
                    if triple_strings && i + 2 < n && chars[i + 1] == c && chars[i + 2] == c {
                        triple = true;
                        end = i + 3;
                    }
                    for _ in i..end {
                        out.push(' ');
                    }
                    i = end;
                    state = State::Str {
                        quote: c,
                        triple,
                        raw: false,
                        hashes: 0,
                    };
                    continue;
                }
                out.push(c);
                i += 1;
            }
            State::LineComment => {
                out.push(c);
                if c == '\n' {
                    state = State::Normal;
                }
                i += 1;
            }
            State::BlockComment { depth } => {
                out.push(c);
                if c == '/' && i + 1 < n && chars[i + 1] == '*' {
                    if nested_blocks {
                        // re-enter with depth+1 on next iteration via state update below
                    }
                    out.push(chars[i + 1]);
                    i += 2;
                    state = State::BlockComment {
                        depth: if nested_blocks { depth + 1 } else { depth },
                    };
                    continue;
                }
                if c == '*' && i + 1 < n && chars[i + 1] == '/' {
                    out.push(chars[i + 1]);
                    i += 2;
                    if depth <= 1 {
                        state = State::Normal;
                    } else {
                        state = State::BlockComment { depth: depth - 1 };
                    }
                    continue;
                }
                i += 1;
            }
            State::Str {
                quote,
                triple,
                raw,
                hashes,
            } => {
                if c == '\n' {
                    out.push('\n'); // preserve line numbers
                    i += 1;
                    if !triple && !raw {
                        // unterminated single-line string: recover to Normal
                        state = State::Normal;
                    }
                    continue;
                }
                if !raw && !triple && c == '\\' && i + 1 < n {
                    out.push(' ');
                    out.push(' ');
                    i += 2;
                    continue;
                }
                if triple {
                    if c == quote && i + 2 < n && chars[i + 1] == quote && chars[i + 2] == quote {
                        out.push(' ');
                        out.push(' ');
                        out.push(' ');
                        i += 3;
                        state = State::Normal;
                        continue;
                    }
                } else if raw {
                    if c == '"' {
                        // check for "### terminator
                        let mut j = i + 1;
                        let mut cnt = 0usize;
                        while j < n && chars[j] == '#' && cnt < hashes {
                            cnt += 1;
                            j += 1;
                        }
                        if cnt == hashes {
                            for _ in 0..(1 + hashes) {
                                out.push(' ');
                            }
                            i = j;
                            state = State::Normal;
                            continue;
                        }
                    }
                } else if c == quote {
                    out.push(' ');
                    i += 1;
                    state = State::Normal;
                    continue;
                }
                out.push(if c == quote { ' ' } else { ' ' });
                i += 1;
            }
        }
    }

    out
}

/// ¿La ruta del archivo corresponde a un archivo de test?
/// (`.test.`/`.spec.`/`__tests__/`/`test/` — cubre JS/TS y cualquier lenguaje)
fn is_test_file_path(file_path: &str) -> bool {
    let p = file_path.replace('\\', "/").to_lowercase();
    p.contains(".test.")
        || p.contains(".spec.")
        || p.contains("__tests__/")
        || p.contains("/tests/")
        || p.contains("/test/")
        || p.starts_with("tests/")
        || p.starts_with("test/")
}

/// Marca las líneas que pertenecen a regiones de test. Los anti-patrones
/// de código (unwrap, panic!, eval, any) no son deuda ahí; los marcadores
/// TODO/FIXME dentro de tests siguen reportándose.
///
/// - Rust: atributos `#[cfg(test)]`, `#[test]`, `#[tokio::test]`,
///   `#[rstest]`, `#[test_case…]` → región = item completo (llaves
///   balanceadas sobre líneas enmascaradas, strings/comments ya fuera).
/// - Python: `def test_*` / `async def test_*` / `class Test*` → región
///   por indentación.
/// - JS/TS: solo por ruta de archivo (los callbacks anidados hacen
///   frágil el balanceo de paréntesis).
fn test_region_mask(
    lines: &[&str],
    masked_lines: &[&str],
    file_path: &str,
    language: &str,
) -> Vec<bool> {
    let n = lines.len();
    let mut mask = vec![false; n];
    if is_test_file_path(file_path) {
        mask.fill(true);
        return mask;
    }
    match language {
        "rust" => {
            for i in 0..n {
                let t = masked_lines.get(i).copied().unwrap_or("").trim();
                // "test" debe ser palabra completa y NO estar negado:
                // `#[cfg(not(test))]` marca código SOLO de producción —
                // tratarlo como región de test enmascaraba la deuda real
                // (574→63 items). Se remueven grupos `not(...)` antes del
                // chequeo; `all(test, not(feature=..))` sigue funcionando.
                let not_group = regex::Regex::new(r"not\s*\([^()]*\)").expect("regex not-group");
                let mut cfg_expr = t.to_string();
                loop {
                    let cleaned = not_group.replace_all(&cfg_expr, "");
                    if cleaned == cfg_expr {
                        break;
                    }
                    cfg_expr = cleaned.into_owned();
                }
                let has_test_word = cfg_expr
                    .split(|c: char| !(c.is_alphanumeric() || c == '_'))
                    .any(|w| w == "test");
                // cfg_attr(test, ..) NO vuelve test-only al item (compila
                // en ambos modos) — no se trata como región de test.
                let is_attr = (t.starts_with("#[cfg(") && has_test_word)
                    || t.starts_with("#[test]")
                    || t.starts_with("#[tokio::test]")
                    || t.starts_with("#[rstest]")
                    || t.starts_with("#[test_case");
                if !is_attr {
                    continue;
                }
                // Buscar la apertura del cuerpo del item (fn o mod) y
                // balancear llaves sobre líneas enmascaradas.
                let mut depth = 0i32;
                let mut started = false;
                let mut j = i;
                while j < n && j < i + 40 {
                    let ml = masked_lines.get(j).copied().unwrap_or("");
                    for ch in ml.chars() {
                        if ch == '{' {
                            depth += 1;
                            started = true;
                        } else if ch == '}' {
                            depth -= 1;
                        }
                    }
                    if started && depth <= 0 {
                        break;
                    }
                    j += 1;
                }
                if started {
                    for m in mask.iter_mut().take(j + 1).skip(i) {
                        *m = true;
                    }
                } else {
                    mask[i] = true;
                }
            }
        }
        "python" => {
            for i in 0..n {
                let line = lines[i];
                let t = line.trim_start();
                let is_def = t.starts_with("def test_")
                    || t.starts_with("async def test_")
                    || t.starts_with("class Test");
                if !is_def {
                    continue;
                }
                let indent = line.len() - t.len();
                mask[i] = true;
                for j in i + 1..n {
                    let l = lines[j];
                    let lt = l.trim();
                    if lt.is_empty() || lt.starts_with('#') {
                        mask[j] = true;
                        continue;
                    }
                    let ind = l.len() - l.trim_start().len();
                    if ind <= indent {
                        break;
                    }
                    mask[j] = true;
                }
            }
        }
        _ => {}
    }
    mask
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_todo_and_fixme_in_rust() {
        let scanner = DebtScanner::new(ScannerConfig::default());
        let code = r#"
// TODO: implement proper rate limiting
fn handle_request() {
    // FIXME: race condition on simultaneous requests
    println!("hello");
}
"#;
        let items = scanner.scan_content("src/server.rs", code);
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].debt_type, DebtType::Todo);
        assert_eq!(items[0].message, "implement proper rate limiting");
        assert_eq!(items[1].debt_type, DebtType::Fixme);
        assert_eq!(items[1].message, "race condition on simultaneous requests");
    }

    #[test]
    fn detects_unwrap_anti_pattern() {
        let scanner = DebtScanner::new(ScannerConfig::default());
        let code = r#"
fn parse_number(s: &str) -> i32 {
    let val = s.parse::<i32>().unwrap();
    val
}
"#;
        let items = scanner.scan_content("src/calculator.rs", code);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].debt_type, DebtType::UnwrapPanic);
    }

    #[test]
    fn detects_js_sync_io_and_any() {
        let scanner = DebtScanner::new(ScannerConfig::default());
        let code = r#"
import fs from 'fs';
export function loadConfig(): any {
    const data = fs.readFileSync('/etc/config.json', 'utf8');
    return JSON.parse(data);
}
"#;
        let items = scanner.scan_content("server/config.ts", code);
        assert_eq!(items.len(), 2);
        let types: Vec<_> = items.iter().map(|i| &i.debt_type).collect();
        assert!(types.contains(&&DebtType::SyncIoInAsync));
        assert!(types.contains(&&DebtType::TypeBypassAny));
    }

    #[test]
    fn ignores_patterns_inside_string_literals() {
        let scanner = DebtScanner::new(ScannerConfig::default());
        let code = r#"
const fixture = "call .unwrap() here // TODO: fake";
const tpl = `unsafe { readFileSync("x") }`;
fn real() { let v = s.parse().unwrap(); }
"#;
        let items = scanner.scan_content("src/prod.rs", code);
        // only the real unwrap on line 4 counts; strings are masked
        let unwraps: Vec<_> = items
            .iter()
            .filter(|i| i.debt_type == DebtType::UnwrapPanic)
            .collect();
        assert_eq!(unwraps.len(), 1);
        assert_eq!(unwraps[0].line_number, 4);
    }

    #[test]
    fn ignores_markers_inside_python_docstrings() {
        let scanner = DebtScanner::new(ScannerConfig::default());
        let code = "def f():\n    \"\"\"\n    TODO: this is doc text, not a marker\n    except: pass\n    \"\"\"\n    pass\n";
        let items = scanner.scan_content("mod.py", code);
        assert!(items.is_empty());
    }

    #[test]
    fn python_hash_comment_does_not_panic() {
        // Regresión 2026-12-01: '#' es marcador de 1 char — nth(1).unwrap()
        // paniqueaba en device-agent/*.py y tumbaba DebtTrackerAgent.
        let scanner = DebtScanner::new(ScannerConfig::default());
        let code = "# comentario\nimport os\n# TODO: fix this\n";
        let items = scanner.scan_content("agent.py", code);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].debt_type, DebtType::Todo);
    }

    #[test]
    fn quotes_inside_comments_do_not_break_state() {
        let scanner = DebtScanner::new(ScannerConfig::default());
        let code = "// he said \"hi\"\nlet x = readFileSync('f');\n";
        let items = scanner.scan_content("a.ts", code);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].debt_type, DebtType::SyncIoInAsync);
    }
}
