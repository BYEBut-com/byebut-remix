//! DIANA Auto-Remediation & Patch Generation Engine
//!
//! Generates unified code patches and architectural remediation plans
//! for detected technical debt items with rollback verification.

use super::prioritizer::PrioritizedDebt;
use super::scanner::DebtType;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RemediationStrategy {
    AutomatedPatch,
    SuggestedRefactor,
    ArchitecturalDesign,
    ManualReview,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemediationPatch {
    pub patch_id: String,
    pub debt_id: String,
    pub file_path: String,
    pub line_number: usize,
    pub strategy: RemediationStrategy,
    pub original_content: String,
    pub patched_content: String,
    pub unified_diff: String,
    pub description: String,
    pub rollback_hash: String,
    pub can_auto_apply: bool,
}

pub struct RemediationEngine;

/// Byte-level mask: `true` = position is inside a string literal or comment
/// and must NOT be patched. Handles Rust/TS/Python common cases:
/// `"..."` (with escapes), `r"..."`/`r#"..."#` raw strings, `'x'` char
/// literals (lifetimes like `'a` are not treated as strings), `//` line
/// comments, and Python triple-quoted strings.
fn literal_mask(line: &str) -> Vec<bool> {
    let b = line.as_bytes();
    let n = b.len();
    let mut mask = vec![false; n];
    let mut i = 0;
    while i < n {
        // Python triple-quoted strings
        if i + 2 < n && b[i] == b'\'' && b[i + 1] == b'\'' && b[i + 2] == b'\'' {
            if let Some(end) = find_subslice(&b[i + 3..], b"'''") {
                let e = (i + 3 + end + 3).min(n);
                for m in mask.iter_mut().take(e).skip(i) {
                    *m = true;
                }
                i = e;
                continue;
            }
        }
        if i + 2 < n && b[i] == b'"' && b[i + 1] == b'"' && b[i + 2] == b'"' {
            if let Some(end) = find_subslice(&b[i + 3..], b"\"\"\"") {
                let e = (i + 3 + end + 3).min(n);
                for m in mask.iter_mut().take(e).skip(i) {
                    *m = true;
                }
                i = e;
                continue;
            }
        }
        // Line comment (// or # at line start handled by caller context;
        // `#` mid-line is a comment in python/shell but not rust — treat
        // `//` only here to stay conservative for Rust).
        if b[i] == b'/' && i + 1 < n && b[i + 1] == b'/' {
            for m in mask.iter_mut().skip(i) {
                *m = true;
            }
            break;
        }
        // Rust raw string: r"..." or r#"..."# / r##"..."## etc.
        if b[i] == b'r' {
            let mut j = i + 1;
            let mut hashes = 0usize;
            while j < n && b[j] == b'#' {
                hashes += 1;
                j += 1;
            }
            if j < n && b[j] == b'"' {
                let mut k = j + 1;
                let mut end = None;
                while k < n {
                    if b[k] == b'"' {
                        let mut h = 0usize;
                        while h < hashes && k + 1 + h < n && b[k + 1 + h] == b'#' {
                            h += 1;
                        }
                        if h == hashes {
                            end = Some(k + 1 + hashes);
                            break;
                        }
                    }
                    k += 1;
                }
                if let Some(e) = end {
                    let e = e.min(n);
                    for m in mask.iter_mut().take(e).skip(i) {
                        *m = true;
                    }
                    i = e;
                    continue;
                }
            }
        }
        // Normal string literal "..." (with backslash escapes)
        if b[i] == b'"' {
            let mut j = i + 1;
            while j < n {
                if b[j] == b'\\' {
                    j += 2;
                    continue;
                }
                if b[j] == b'"' {
                    j += 1;
                    break;
                }
                j += 1;
            }
            let e = j.min(n);
            for m in mask.iter_mut().take(e).skip(i) {
                *m = true;
            }
            i = e;
            continue;
        }
        // Char literal 'x' / '\n' — only when a closing quote appears
        // quickly; otherwise it's a lifetime ('a, 'static) and stays code.
        if b[i] == b'\'' {
            let mut j = i + 1;
            let mut escaped = false;
            let mut closed = None;
            while j < n && j <= i + 8 {
                if escaped {
                    escaped = false;
                    j += 1;
                    continue;
                }
                match b[j] {
                    b'\\' => {
                        escaped = true;
                        j += 1;
                    }
                    b'\'' => {
                        closed = Some(j + 1);
                        break;
                    }
                    b' ' | b',' | b')' | b'>' | b'{' | b'=' | b';' => break,
                    _ => j += 1,
                }
            }
            if let Some(e) = closed {
                let e = e.min(n);
                for m in mask.iter_mut().take(e).skip(i) {
                    *m = true;
                }
                i = e;
                continue;
            }
        }
        i += 1;
    }
    mask
}

fn find_subslice(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack
        .windows(needle.len())
        .position(|w| w == needle)
}

/// Byte positions of `needle` occurrences that are in real code
/// (outside string literals and comments).
/// Extrae el receiver de un `.unwrap()` en `pos` para generar un mensaje
/// `.expect()` útil: retrocede hasta un delimitador de statement
/// (`= ( , ; { }` o inicio de línea) y toma la expresión resultante,
/// truncada y sanitizada. Fallback: "value".
fn unwrap_receiver(line: &str, pos: usize) -> String {
    // Walk-back desde el '.' de `.unwrap()`: el receiver es el sufijo
    // expresión balanceada. Se detiene en `= ; { } ,` o newline a
    // profundidad de paréntesis 0, y en `(`/`[` que quedarían
    // desbalanceados (esa apertura pertenece al statement exterior,
    // p.ej. `assert!(` o `let x = (`).
    let before = &line[..pos.min(line.len())];
    let bytes = before.as_bytes();
    let mut depth = 0i32;
    let mut start = bytes.len();
    for (i, &b) in bytes.iter().enumerate().rev() {
        match b {
            b')' | b']' => depth += 1,
            b'(' | b'[' => {
                if depth == 0 {
                    break;
                }
                depth -= 1;
            }
            b'=' | b';' | b'{' | b'}' | b',' | b'\n' if depth == 0 => break,
            _ => {}
        }
        start = i;
    }
    let mut receiver = before[start..].trim();
    // Quitar prefijos de operador que no describen el valor
    // (`!foo.unwrap()` → `foo`).
    receiver = receiver.trim_start_matches(['!', '&']);
    if receiver.is_empty() {
        receiver = "value";
    }
    let mut out = receiver.chars().take(60).collect::<String>();
    while !out.is_char_boundary(out.len()) {
        out.pop();
    }
    out = out.trim_end().to_string();
    out.replace('"', "'").replace('\\', "\\\\")
}

fn code_positions(line: &str, needle: &str) -> Vec<usize> {
    let mask = literal_mask(line);
    line.match_indices(needle)
        .map(|(idx, _)| idx)
        .filter(|&idx| {
            idx + needle.len() <= mask.len()
                && !mask[idx..idx + needle.len()].iter().any(|&m| m)
        })
        .collect()
}

impl RemediationEngine {
    pub fn new() -> Self {
        Self
    }

    /// Generate an automated patch or suggested refactor for a prioritized debt item
    pub fn generate_patch(&self, debt: &PrioritizedDebt) -> RemediationPatch {
        let item = &debt.classified.item;
        let line = &item.line_content;

        let (strategy, patched_line, description, can_auto_apply) = match item.debt_type {
            DebtType::UnwrapPanic => {
                let positions = if item.language == "rust" {
                    code_positions(line, ".unwrap()")
                } else {
                    Vec::new()
                };
                if !positions.is_empty() {
                    // Mensaje derivado del receiver real (`foo.bar()` →
                    // `.expect("foo.bar() must succeed")`) — mucho más útil
                    // que el genérico "invariant" para quien lea el panic.
                    let mut new_line = line.clone();
                    for &pos in positions.iter().rev() {
                        let receiver = unwrap_receiver(line, pos);
                        let replacement = format!(".expect(\"{} must succeed\")", receiver);
                        new_line
                            .replace_range(pos..pos + ".unwrap()".len(), &replacement);
                    }
                    (
                        RemediationStrategy::AutomatedPatch,
                        new_line,
                        "Replace naked unwrap() with receiver-specific expect() assertion"
                            .to_string(),
                        true,
                    )
                } else {
                    (
                        RemediationStrategy::SuggestedRefactor,
                        line.clone(),
                        "Replace panic!/unwrap with Result propagation using ? operator"
                            .to_string(),
                        false,
                    )
                }
            }
            DebtType::TypeBypassAny => {
                let any_positions = code_positions(line, ": any");
                let as_positions = code_positions(line, "as any");
                if !any_positions.is_empty() {
                    let mut new_line = line.clone();
                    for &pos in any_positions.iter().rev() {
                        new_line.replace_range(pos..pos + ": any".len(), ": unknown");
                    }
                    (
                        RemediationStrategy::AutomatedPatch,
                        new_line,
                        "Replace 'any' with type-safe 'unknown' and narrow at call site"
                            .to_string(),
                        true,
                    )
                } else if !as_positions.is_empty() {
                    let mut new_line = line.clone();
                    for &pos in as_positions.iter().rev() {
                        new_line.replace_range(pos..pos + "as any".len(), "as unknown");
                    }
                    (
                        RemediationStrategy::AutomatedPatch,
                        new_line,
                        "Replace unsafe 'as any' with 'as unknown' type boundary".to_string(),
                        true,
                    )
                } else {
                    (
                        RemediationStrategy::SuggestedRefactor,
                        line.clone(),
                        "Add explicit TypeScript interface to eliminate any".to_string(),
                        false,
                    )
                }
            }
            DebtType::SyncIoInAsync => {
                if line.contains("readFileSync") {
                    let new_line = line.replace("readFileSync", "await fs.promises.readFile");
                    (
                        RemediationStrategy::SuggestedRefactor,
                        new_line,
                        "Convert blocking readFileSync to async fs.promises.readFile".to_string(),
                        false,
                    )
                } else {
                    (
                        RemediationStrategy::SuggestedRefactor,
                        line.clone(),
                        "Migrate synchronous file system operation to asynchronous non-blocking equivalent".to_string(),
                        false,
                    )
                }
            }
            DebtType::BareExcept => {
                // Guard: if the `except` keyword sits inside a string literal
                // (e.g. a docstring example), do not auto-patch the whole line.
                let except_pos = line.find("except").unwrap_or(0);
                let mask = literal_mask(line);
                if except_pos < mask.len() && mask[except_pos] {
                    (
                        RemediationStrategy::ManualReview,
                        line.clone(),
                        "'except' match is inside a string literal — manual review"
                            .to_string(),
                        false,
                    )
                } else {
                    let leading_whitespace = line
                        .chars()
                        .take_while(|c| c.is_whitespace())
                        .collect::<String>();
                    let new_line = format!(
                        "{}except Exception as exc:  # DIANA auto-guard",
                        leading_whitespace
                    );
                    (
                        RemediationStrategy::AutomatedPatch,
                        new_line,
                        "Replace bare except with 'except Exception' to preserve SystemExit and KeyboardInterrupt".to_string(),
                        true,
                    )
                }
            }
            DebtType::Todo => {
                let debt_tag = format!(
                    "// @debt(id=\"{}\", rank={}, roi={:.1})",
                    item.id, debt.priority_rank, debt.roi_ratio
                );
                let new_line = format!("{}\n{}", line, debt_tag);
                (
                    RemediationStrategy::AutomatedPatch,
                    new_line,
                    "Enrich TODO with sovereign tracking metadata tag".to_string(),
                    true,
                )
            }
            DebtType::DangerousEval => (
                RemediationStrategy::ArchitecturalDesign,
                line.clone(),
                "Refactor dynamic eval() to a deterministic parser or lookup dictionary"
                    .to_string(),
                false,
            ),
            _ => (
                RemediationStrategy::ManualReview,
                line.clone(),
                format!(
                    "Review and remediate {}: {}",
                    item.debt_type.as_str(),
                    item.message
                ),
                false,
            ),
        };

        let unified_diff = format!(
            "--- a/{}\n+++ b/{}\n@@ -{},1 +{},1 @@\n- {}\n+ {}",
            item.file_path,
            item.file_path,
            item.line_number,
            item.line_number,
            line.trim_end(),
            patched_line.trim_end()
        );

        let mut hasher = Sha256::new();
        hasher.update(line.as_bytes());
        let rollback_hash = format!("sha256:{:x}", hasher.finalize());

        RemediationPatch {
            patch_id: format!("patch-{}", item.id),
            debt_id: item.id.clone(),
            file_path: item.file_path.clone(),
            line_number: item.line_number,
            strategy,
            original_content: line.clone(),
            patched_content: patched_line,
            unified_diff,
            description,
            rollback_hash,
            can_auto_apply,
        }
    }

    /// Generate remediation patches for all prioritized debt items
    pub fn generate_patches(&self, debts: &[PrioritizedDebt]) -> Vec<RemediationPatch> {
        debts.iter().map(|d| self.generate_patch(d)).collect()
    }
}

impl Default for RemediationEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::diana::classifier::{ClassifiedDebt, DebtCategory, DebtSeverity};
    use crate::diana::scanner::{DebtItem, DebtType};

    #[test]
    fn generates_patch_for_rust_unwrap() {
        let engine = RemediationEngine::new();
        let debt = PrioritizedDebt {
            classified: ClassifiedDebt {
                item: DebtItem {
                    id: "test-123".into(),
                    debt_type: DebtType::UnwrapPanic,
                    file_path: "src/main.rs".into(),
                    line_number: 42,
                    column: 5,
                    line_content: "    let cfg = load_config().unwrap();".into(),
                    snippet: "".into(),
                    message: "config unwrap".into(),
                    language: "rust".into(),
                },
                severity: DebtSeverity::High,
                category: DebtCategory::CrashRisk,
                confidence: 0.9,
                rationale: "Unwrap in main".into(),
                is_critical_path: true,
            },
            business_value_score: 85.0,
            effort_hours: 0.25,
            roi_ratio: 34.0,
            domain_name: "Rust Core".into(),
            priority_rank: 1,
        };

        let patch = engine.generate_patch(&debt);
        assert!(patch.can_auto_apply);
        assert_eq!(patch.strategy, RemediationStrategy::AutomatedPatch);
        assert!(patch.patched_content.contains(".expect("));
        assert!(patch.unified_diff.contains("--- a/src/main.rs"));
        assert!(patch.unified_diff.contains("+++ b/src/main.rs"));
    }

    #[test]
    fn generates_patch_for_python_bare_except() {
        let engine = RemediationEngine::new();
        let debt = PrioritizedDebt {
            classified: ClassifiedDebt {
                item: DebtItem {
                    id: "py-1".into(),
                    debt_type: DebtType::BareExcept,
                    file_path: "device-agent/rewards.py".into(),
                    line_number: 100,
                    column: 1,
                    line_content: "    except:".into(),
                    snippet: "".into(),
                    message: "bare except".into(),
                    language: "python".into(),
                },
                severity: DebtSeverity::High,
                category: DebtCategory::CrashRisk,
                confidence: 0.9,
                rationale: "Bare except".into(),
                is_critical_path: false,
            },
            business_value_score: 75.0,
            effort_hours: 0.5,
            roi_ratio: 15.0,
            domain_name: "Device Agent".into(),
            priority_rank: 2,
        };

        let patch = engine.generate_patch(&debt);
        assert!(patch.can_auto_apply);
        assert!(patch.patched_content.contains("except Exception as exc:"));
    }

    fn rust_unwrap_debt(line_content: &str) -> PrioritizedDebt {
        PrioritizedDebt {
            classified: ClassifiedDebt {
                item: DebtItem {
                    id: "test-str".into(),
                    debt_type: DebtType::UnwrapPanic,
                    file_path: "src/example.rs".into(),
                    line_number: 10,
                    column: 1,
                    line_content: line_content.into(),
                    snippet: "".into(),
                    message: "unwrap in string".into(),
                    language: "rust".into(),
                },
                severity: DebtSeverity::Low,
                category: DebtCategory::CrashRisk,
                confidence: 0.9,
                rationale: "test".into(),
                is_critical_path: false,
            },
            business_value_score: 10.0,
            effort_hours: 0.1,
            roi_ratio: 1.0,
            domain_name: "test".into(),
            priority_rank: 9,
        }
    }

    #[test]
    fn skips_unwrap_inside_string_literal() {
        let engine = RemediationEngine::new();
        // Regression: example code inside a string must NOT be patched.
        let debt = rust_unwrap_debt(
            r#"        "parse the result with .unwrap() before storing","#,
        );
        let patch = engine.generate_patch(&debt);
        assert!(!patch.can_auto_apply);
        assert_eq!(patch.patched_content, debt.classified.item.line_content);
    }

    #[test]
    fn patches_only_code_unwrap_on_mixed_line() {
        let engine = RemediationEngine::new();
        let line = r#"let s = ".unwrap()"; let x = foo.unwrap();"#;
        let debt = rust_unwrap_debt(line);
        let patch = engine.generate_patch(&debt);
        assert!(patch.can_auto_apply);
        // String literal untouched, code occurrence patched.
        assert!(patch.patched_content.contains(r#"".unwrap()""#));
        assert!(patch.patched_content.contains(".expect("));
        assert_eq!(patch.patched_content.matches(".unwrap()").count(), 1);
    }

    #[test]
    fn skips_unwrap_in_comment() {
        let engine = RemediationEngine::new();
        let debt = rust_unwrap_debt("let x = 1; // call .unwrap() here");
        let patch = engine.generate_patch(&debt);
        assert!(!patch.can_auto_apply);
    }
}
