//! Optional local-LLM polishing of the synthesized front matter.
//!
//! Uses a local Ollama instance (`PATENT_FORGE_OLLAMA_URL`, default
//! `http://localhost:11434`) and a coder model
//! (`PATENT_FORGE_LLM_MODEL`, default `qwen2.5-coder:7b`). Source code never
//! leaves the machine — only the already-extracted keywords/signatures are
//! sent to the local model. Any failure falls back to the deterministic text.

use anyhow::Result;
use serde::Deserialize;

#[derive(Deserialize)]
struct GenResp {
    response: String,
}

/// Ask the local model to rewrite `abstract_text`/`summary` for the given
/// invention theme. Returns (abstract, summary); on any error returns the
/// inputs unchanged.
pub fn polish_front_matter(
    client: &reqwest::blocking::Client,
    base_url: &str,
    model: &str,
    theme: &str,
    keywords: &[String],
    abstract_text: &str,
    summary: &str,
) -> (String, String) {
    let prompt = format!(
        "You are a patent specification writer. Rewrite the following abstract \
         and summary so they describe THIS invention precisely: '{}' (key terms: {}). \
         Keep them under 180 words each, formal USPTO style, no marketing language, \
         no invented metrics or numbers. Output exactly two sections:\n\
         ABSTRACT: <text>\nSUMMARY: <text>\n\n\
         ABSTRACT (draft): {}\nSUMMARY (draft): {}",
        theme,
        keywords.join(", "),
        abstract_text,
        summary
    );
    crate::egress::log_str(base_url, "ollama-llm-polish", &prompt);
    let url = format!("{}/api/generate", base_url.trim_end_matches('/'));
    let body = serde_json::json!({
        "model": model,
        "prompt": prompt,
        "stream": false,
        "options": { "temperature": 0.3, "num_predict": 700 }
    });
    let resp: GenResp = match client.post(&url).json(&body).send() {
        Ok(r) => match r.json() {
            Ok(j) => j,
            Err(_) => return (abstract_text.to_string(), summary.to_string()),
        },
        Err(_) => return (abstract_text.to_string(), summary.to_string()),
    };
    parse_sections(&resp.response).unwrap_or_else(|| {
        (abstract_text.to_string(), summary.to_string())
    })
}

fn parse_sections(text: &str) -> Option<(String, String)> {
    let abs_marker = text.find("ABSTRACT:")?;
    let sum_marker = text.find("SUMMARY:")?;
    if sum_marker <= abs_marker {
        return None;
    }
    let abs = text[abs_marker + 9..sum_marker].trim().to_string();
    let sum = text[sum_marker + 8..].trim().to_string();
    if abs.len() < 40 || sum.len() < 40 {
        return None;
    }
    Some((abs, sum))
}

/// Build a blocking client with a generous timeout for local generation.
pub fn client() -> Result<reqwest::blocking::Client> {
    Ok(reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(180))
        .build()?)
}

/// Resolve Ollama base URL + model from env.
pub fn config() -> (String, String) {
    let url = std::env::var("PATENT_FORGE_OLLAMA_URL")
        .unwrap_or_else(|_| "http://localhost:11434".to_string());
    let model = std::env::var("PATENT_FORGE_LLM_MODEL")
        .unwrap_or_else(|_| "qwen2.5-coder:7b".to_string());
    (url, model)
}
