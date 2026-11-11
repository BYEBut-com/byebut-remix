//! Lightweight few-shot retrieval for generation prompts.
//!
//! Reads a directory of examples (.txt, .md, .jsonl) and picks the top-k most
//! relevant to a query by word-overlap scoring. This is intentionally simple —
//! it mirrors the role of CanonicalRAG without depending on rust-shared-modules.
//!
//! Intended use: `--dataset .agents/training/canonical` or any folder of
//! code/documentation examples.

use std::collections::HashSet;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone)]
pub struct Example {
    pub source: String,
    pub text: String,
}

/// Load all examples from a directory (non-recursive for .txt/.md, one level
/// for .jsonl files in subdirectories like the canonical dataset layout).
pub fn load_dataset(dir: &Path) -> Vec<Example> {
    let mut examples = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else {
        return examples;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            // One level of nesting (e.g. canonical/codebase/, canonical/prompts/)
            if let Ok(sub) = fs::read_dir(&path) {
                for sub_entry in sub.flatten() {
                    collect_file(&sub_entry.path(), &mut examples);
                }
            }
        } else {
            collect_file(&path, &mut examples);
        }
    }
    examples
}

fn collect_file(path: &Path, examples: &mut Vec<Example>) {
    let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
        return;
    };
    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("example")
        .to_string();

    match ext.to_lowercase().as_str() {
        "txt" | "md" => {
            if let Ok(text) = fs::read_to_string(path) {
                if !text.trim().is_empty() {
                    examples.push(Example {
                        source: name,
                        text: text.chars().take(4000).collect(),
                    });
                }
            }
        }
        "jsonl" => {
            if let Ok(content) = fs::read_to_string(path) {
                for line in content.lines() {
                    let line = line.trim();
                    if line.is_empty() {
                        continue;
                    }
                    // Extract a text field if present; otherwise use the raw line
                    let text = serde_json::from_str::<serde_json::Value>(line)
                        .ok()
                        .and_then(|v| {
                            ["content", "text", "response", "answer", "output"]
                                .iter()
                                .find_map(|k| v.get(*k).and_then(|x| x.as_str()).map(String::from))
                        })
                        .unwrap_or_else(|| line.to_string());
                    if text.len() > 40 {
                        examples.push(Example {
                            source: format!("{}:{}", name, examples.len()),
                            text: text.chars().take(4000).collect(),
                        });
                    }
                }
            }
        }
        _ => {}
    }
}

fn words(text: &str) -> HashSet<String> {
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.len() > 2)
        .map(String::from)
        .collect()
}

/// Retrieve the top-k examples most relevant to `query` by word overlap.
pub fn retrieve<'a>(examples: &'a [Example], query: &str, k: usize) -> Vec<&'a Example> {
    let q = words(query);
    if q.is_empty() {
        return Vec::new();
    }

    let mut scored: Vec<(usize, &Example)> = examples
        .iter()
        .map(|ex| {
            let ew = words(&ex.text);
            let overlap = q.intersection(&ew).count();
            (overlap, ex)
        })
        .filter(|(score, _)| *score > 0)
        .collect();

    scored.sort_by(|a, b| b.0.cmp(&a.0));
    scored.into_iter().take(k).map(|(_, ex)| ex).collect()
}

/// Format retrieved examples as a few-shot block for the prompt.
pub fn format_few_shot(examples: &[&Example], max_chars_per_example: usize) -> String {
    if examples.is_empty() {
        return String::new();
    }
    let mut out = String::from("Reference examples (style/quality guidance):\n\n");
    for (i, ex) in examples.iter().enumerate() {
        let text: String = ex.text.chars().take(max_chars_per_example).collect();
        out.push_str(&format!("--- Example {} ({}) ---\n{}\n\n", i + 1, ex.source, text));
    }
    out
}
