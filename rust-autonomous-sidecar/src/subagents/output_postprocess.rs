//! Output postprocess — capa determinista para outputs de subagentes.
//!
//! Doctrina asset-forge aplicada a agentes (espejo de
//! `rust-media-sidecar/src/modules/asset_postprocess.rs`): el agente
//! genera (incierto, LLM) → este módulo purifica (determinista, cero
//! LLM) → `OutputMeta` mide → `gate_failed` dispara regeneración.
//!
//! Las ops de texto se aplican recursivamente a TODOS los string values
//! dentro de `result.result`. Ops de gate no mutan: solo miden y
//! declaran `gate_failed` (la capa middleware decide fail/retry).
//!
//! `ops_applied` en `OutputMeta` = proveniencia replayable: mismo
//! output crudo + mismas ops = mismo resultado.

use crate::subagents::SubagentResult;
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::OnceLock;

/// Op de postproceso determinista — se aplica en orden declarado.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum OutputOp {
    /// Quita artefactos markdown: zero-width chars, comentarios HTML,
    /// fences ``` colgantes al final del string.
    StripMarkdownArtifacts,
    /// Quita secuencias ANSI ESC[... del output (stdout de comandos).
    StripAnsi,
    /// Si un string parsea como JSON, lo reemplaza por el Value parseado.
    NormalizeJson,
    /// Elimina líneas duplicadas dentro de cada string (orden preservado).
    DedupeLines,
    /// Redacta secretos con patrones conocidos → `[REDACTED]`.
    RedactSecrets,
    /// Trunca cada string value a `max_bytes` chars.
    TruncateToBudget { max_bytes: usize },
    /// Remueve U+FFFD (replacement char de UTF-8 roto).
    EnsureUtf8,
    /// Gate: `gate_failed="empty_output"` si result es Null/vacío.
    EnforceNonEmpty,
    /// Gate: `gate_failed="below_min_bytes"` si JSON serializado < min.
    EnforceMinBytes { min_bytes: usize },
}

/// Métricas del postproceso — equivalente a `cells_meta` del forge:
/// evidencia de calidad por output + proveniencia de ops aplicadas.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct OutputMeta {
    /// Ops aplicadas en orden (formato legible: "strip_ansi",
    /// "truncate_to_budget:65536").
    pub ops_applied: Vec<String>,
    pub bytes_in: usize,
    pub bytes_out: usize,
    pub truncated: bool,
    pub redactions: usize,
    /// Si una op gate falló: "empty_output" | "below_min_bytes".
    pub gate_failed: Option<String>,
}

fn serialized_len(v: &Value) -> usize {
    serde_json::to_string(v).map(|s| s.len()).unwrap_or(0)
}

/// Walk post-order: primero recurre hijos, después aplica `f` al nodo.
/// Post-order evita que NormalizeJson re-procese lo que acaba de parsear.
fn walk_values(v: &mut Value, f: &mut impl FnMut(&mut Value)) {
    match v {
        Value::Array(arr) => {
            for item in arr.iter_mut() {
                walk_values(item, f);
            }
        }
        Value::Object(map) => {
            for (_, val) in map.iter_mut() {
                walk_values(val, f);
            }
        }
        _ => {}
    }
    f(v);
}

fn ansi_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\x1b\[[0-9;]*[a-zA-Z]").expect("ansi regex"))
}

fn secret_res() -> &'static [Regex; 5] {
    static RES: OnceLock<[Regex; 5]> = OnceLock::new();
    RES.get_or_init(|| {
        [
            Regex::new(r"sk-[A-Za-z0-9]{20,}").expect("re sk"),
            Regex::new(r"ghp_[A-Za-z0-9]{20,}").expect("re ghp"),
            Regex::new(r"github_pat_[A-Za-z0-9_]{20,}").expect("re ghpat"),
            Regex::new(r"Bearer [A-Za-z0-9._\-]{20,}").expect("re bearer"),
            Regex::new(
                r"(?i)(api[_-]?key|apikey|secret|token|password|passwd)\s*[:=]\s*\S{8,}",
            )
            .expect("re kv"),
        ]
    })
}

fn clean_md_artifacts(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::with_capacity(s.len());
    let mut in_comment = false;
    let mut i = 0usize;
    while i < chars.len() {
        let c = chars[i];
        if in_comment {
            if c == '-' && i + 2 < chars.len() && chars[i + 1] == '-' && chars[i + 2] == '>' {
                i += 3;
                in_comment = false;
                continue;
            }
            i += 1;
            continue;
        }
        if c == '<' && i + 3 < chars.len() && chars[i + 1] == '!' && chars[i + 2] == '-' && chars[i + 3] == '-' {
            in_comment = true;
            i += 4;
            continue;
        }
        // zero-width chars
        if ('\u{200B}'..='\u{200F}').contains(&c) || c == '\u{FEFF}' {
            i += 1;
            continue;
        }
        out.push(c);
        i += 1;
    }
    // fences ``` colgantes al final (impares = sin cerrar)
    let backticks = out.matches("```").count();
    if backticks % 2 == 1 {
        if let Some(idx) = out.rfind("```") {
            out.truncate(idx);
        }
    }
    out
}

fn dedupe_lines(s: &str) -> String {
    let mut seen = std::collections::HashSet::new();
    let mut out = String::with_capacity(s.len());
    for line in s.split_inclusive('\n') {
        let key = line.trim_end_matches(['\n', '\r']);
        if seen.insert(key.to_string()) {
            out.push_str(line);
        }
    }
    out
}

/// Aplica una op sobre el result completo. Devuelve nombre legible para
/// `ops_applied` y actualiza contadores de meta.
fn apply_one(result: &mut SubagentResult, op: &OutputOp, meta: &mut OutputMeta) -> String {
    match op {
        OutputOp::StripMarkdownArtifacts => {
            walk_values(&mut result.result, &mut |v| {
                if let Value::String(s) = v {
                    *s = clean_md_artifacts(s);
                }
            });
            "strip_markdown_artifacts".to_string()
        }
        OutputOp::StripAnsi => {
            let re = ansi_re();
            walk_values(&mut result.result, &mut |v| {
                if let Value::String(s) = v {
                    *s = re.replace_all(s, "").into_owned();
                }
            });
            "strip_ansi".to_string()
        }
        OutputOp::NormalizeJson => {
            walk_values(&mut result.result, &mut |v| {
                if let Value::String(s) = v {
                    let t = s.trim();
                    if t.starts_with('{') || t.starts_with('[') {
                        if let Ok(parsed) = serde_json::from_str::<Value>(t) {
                            *v = parsed;
                        }
                    }
                }
            });
            "normalize_json".to_string()
        }
        OutputOp::DedupeLines => {
            walk_values(&mut result.result, &mut |v| {
                if let Value::String(s) = v {
                    *s = dedupe_lines(s);
                }
            });
            "dedupe_lines".to_string()
        }
        OutputOp::RedactSecrets => {
            let res = secret_res();
            walk_values(&mut result.result, &mut |v| {
                if let Value::String(s) = v {
                    for re in res.iter() {
                        let before = s.clone();
                        *s = re.replace_all(s, "[REDACTED]").into_owned();
                        if *s != before {
                            meta.redactions += 1;
                        }
                    }
                }
            });
            "redact_secrets".to_string()
        }
        OutputOp::TruncateToBudget { max_bytes } => {
            walk_values(&mut result.result, &mut |v| {
                if let Value::String(s) = v {
                    if s.len() > *max_bytes {
                        let mut end = *max_bytes;
                        while !s.is_char_boundary(end) {
                            end -= 1;
                        }
                        s.truncate(end);
                        meta.truncated = true;
                    }
                }
            });
            format!("truncate_to_budget:{max_bytes}")
        }
        OutputOp::EnsureUtf8 => {
            walk_values(&mut result.result, &mut |v| {
                if let Value::String(s) = v {
                    if s.contains('\u{FFFD}') {
                        *s = s.replace('\u{FFFD}', "");
                    }
                }
            });
            "ensure_utf8".to_string()
        }
        OutputOp::EnforceNonEmpty => {
            let empty = match &result.result {
                Value::Null => true,
                Value::String(s) => s.trim().is_empty(),
                Value::Array(a) => a.is_empty(),
                Value::Object(o) => o.is_empty(),
                _ => false,
            };
            if empty {
                meta.gate_failed = Some("empty_output".to_string());
            }
            "enforce_non_empty".to_string()
        }
        OutputOp::EnforceMinBytes { min_bytes } => {
            if serialized_len(&result.result) < *min_bytes {
                meta.gate_failed = Some("below_min_bytes".to_string());
            }
            format!("enforce_min_bytes:{min_bytes}")
        }
    }
}

/// Ops efectivas para un agente: en Fase 2 acá se consultarán overrides
/// declarados por contrato; hoy resuelve vía playbook por categoría.
/// Vector vacío = passthrough total (comportamiento pre-capa).
pub fn ops_for(agent_name: &str) -> Vec<OutputOp> {
    crate::subagents::output_playbook::recommended_ops(agent_name)
}

/// Aplica `ops` en orden sobre `result.result` y devuelve `OutputMeta`.
/// No decide fallos: el gate queda declarado en `meta.gate_failed` — la
/// capa middleware convierte eso en retry/fallo (doctrina forge:
/// "sheet malo → regenerar, no forzar").
pub fn apply_ops(result: &mut SubagentResult, ops: &[OutputOp]) -> OutputMeta {
    let mut meta = OutputMeta {
        bytes_in: serialized_len(&result.result),
        ..OutputMeta::default()
    };
    for op in ops {
        // Una vez que un gate falló, los gates siguientes no lo pisan.
        if meta.gate_failed.is_some()
            && matches!(op, OutputOp::EnforceNonEmpty | OutputOp::EnforceMinBytes { .. })
        {
            continue;
        }
        let name = apply_one(result, op, &mut meta);
        meta.ops_applied.push(name);
    }
    meta.bytes_out = serialized_len(&result.result);
    meta
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn mk_result(v: Value) -> SubagentResult {
        SubagentResult::success("t".into(), "TestAgent".into(), v, 0)
    }

    #[test]
    fn strip_markdown_removes_zero_width_and_comments() {
        let mut r = mk_result(json!({"text": "hola\u{200B} mundo <!-- comentario --> fin"}));
        apply_ops(&mut r, &[OutputOp::StripMarkdownArtifacts]);
        assert_eq!(r.result["text"], json!("hola mundo  fin"));
    }

    #[test]
    fn strip_markdown_removes_unclosed_fence() {
        let mut r = mk_result(json!({"text": "código\n```rust\nfn x() {}\n```"}));
        apply_ops(&mut r, &[OutputOp::StripMarkdownArtifacts]);
        // fences balanceados (2) → no se tocan
        assert!(r.result["text"].as_str().unwrap().contains("```rust"));
        let mut r2 = mk_result(json!({"text": "código\n```rust\nfn x() {}"}));
        apply_ops(&mut r2, &[OutputOp::StripMarkdownArtifacts]);
        assert!(!r2.result["text"].as_str().unwrap().contains("```"));
    }

    #[test]
    fn strip_ansi_removes_escape_sequences() {
        let mut r = mk_result(json!({"out": "\u{1b}[32mok\u{1b}[0m done"}));
        apply_ops(&mut r, &[OutputOp::StripAnsi]);
        assert_eq!(r.result["out"], json!("ok done"));
    }

    #[test]
    fn normalize_json_parses_json_strings() {
        let mut r = mk_result(json!({"payload": "{\"a\":1}", "plain": "no json"}));
        apply_ops(&mut r, &[OutputOp::NormalizeJson]);
        assert_eq!(r.result["payload"], json!({"a": 1}));
        assert_eq!(r.result["plain"], json!("no json"));
    }

    #[test]
    fn dedupe_lines_preserves_order() {
        let mut r = mk_result(json!({"log": "a\nb\na\nc\nb\n"}));
        apply_ops(&mut r, &[OutputOp::DedupeLines]);
        assert_eq!(r.result["log"], json!("a\nb\nc\n"));
    }

    #[test]
    fn redact_secrets_masks_patterns() {
        let mut r = mk_result(json!({"out": "key sk-abcdefghijklmnopqrstuvwx y ghp_1234567890abcdefghij"}));
        let meta = apply_ops(&mut r, &[OutputOp::RedactSecrets]);
        let s = r.result["out"].as_str().unwrap();
        assert!(!s.contains("sk-abcdef"));
        assert!(s.contains("[REDACTED]"));
        assert!(meta.redactions >= 2);
    }

    #[test]
    fn truncate_to_budget_cuts_and_flags() {
        let mut r = mk_result(json!({"big": "x".repeat(100)}));
        let meta = apply_ops(&mut r, &[OutputOp::TruncateToBudget { max_bytes: 10 }]);
        assert_eq!(r.result["big"].as_str().unwrap().len(), 10);
        assert!(meta.truncated);
    }

    #[test]
    fn ensure_utf8_strips_replacement_char() {
        let mut r = mk_result(json!({"t": "a\u{FFFD}b"}));
        apply_ops(&mut r, &[OutputOp::EnsureUtf8]);
        assert_eq!(r.result["t"], json!("ab"));
    }

    #[test]
    fn enforce_non_empty_gates_null_and_empty() {
        let mut r = mk_result(Value::Null);
        let meta = apply_ops(&mut r, &[OutputOp::EnforceNonEmpty]);
        assert_eq!(meta.gate_failed.as_deref(), Some("empty_output"));
        let mut r2 = mk_result(json!({"data": [1, 2]}));
        let meta2 = apply_ops(&mut r2, &[OutputOp::EnforceNonEmpty]);
        assert!(meta2.gate_failed.is_none());
    }

    #[test]
    fn enforce_min_bytes_gates_small_payloads() {
        let mut r = mk_result(json!("hi"));
        let meta = apply_ops(&mut r, &[OutputOp::EnforceMinBytes { min_bytes: 100 }]);
        assert_eq!(meta.gate_failed.as_deref(), Some("below_min_bytes"));
    }

    #[test]
    fn ops_applied_records_order() {
        let mut r = mk_result(json!({"t": "  {\"x\":1}  "}));
        let meta = apply_ops(
            &mut r,
            &[
                OutputOp::NormalizeJson,
                OutputOp::StripAnsi,
                OutputOp::EnforceNonEmpty,
            ],
        );
        assert_eq!(
            meta.ops_applied,
            vec!["normalize_json", "strip_ansi", "enforce_non_empty"]
        );
        assert!(meta.bytes_in > 0 && meta.bytes_out > 0);
    }
}
