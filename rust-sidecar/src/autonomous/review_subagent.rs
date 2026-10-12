//! ReviewSubagent — llama al ModelProvider con una rúbrica específica y parsea los findings.
//!
//! Dos instancias:
//!   - ReviewerId::LocalState     → rúbrica pre/post-estado
//!   - ReviewerId::SecondContract → rúbrica contrato observable
//!
//! Aislamiento: cada instancia no ve ni el prompt ni los findings de la otra.

use std::sync::Arc;

use super::review_types::{Findings, Issue, ReviewPacket, ReviewerId, Severity};
use crate::llm_integration::model_provider::{CompletionRequest, ModelProvider, ProviderError};

// ────────────────────────────────────────────────────────────────────────────
// Prompts de rúbrica
// ────────────────────────────────────────────────────────────────────────────

const SYSTEM_LOCAL_STATE: &str = r#"You are a senior code reviewer specialized in state mutation analysis.

RUBRIC — LocalState:
For every mutation in the diff, trace the pre-state and the post-state.
Identify ONE concrete input value that would produce a different outcome than the author expects.
DO NOT file an issue unless you can name that specific input in the `evidence` field.
Ignore style, formatting, praise, and nitpicks entirely.

Output ONLY valid JSON matching this schema:
{"issues":[{"severity":"blocker|major|minor","category":"<string>","file":"<path>","line":<number>,"title":"<string>","why":"<string>","evidence":"<concrete input that dissentss>","suggestion":"<string>"}]}

severity must be exactly one of: blocker, major, minor.
Omit any issue with severity style, praise, nit, or any other value.
"#;

const SYSTEM_SECOND_CONTRACT: &str = r#"You are a senior code reviewer specialized in observable contract verification.

RUBRIC — SecondContract:
Identify observable contracts: function signatures, HTTP status codes, persisted fields, public API shapes.
File an issue ONLY if a caller or a database row would observe a violation of an existing contract.
Ignore internal implementation details that have no external observable effect.
Ignore style, formatting, praise, and nitpicks entirely.

Output ONLY valid JSON matching this schema:
{"issues":[{"severity":"blocker|major|minor","category":"<string>","file":"<path>","line":<number>,"title":"<string>","why":"<string>","evidence":"<caller or db row that would observe the violation>","suggestion":"<string>"}]}

severity must be exactly one of: blocker, major, minor.
Omit any issue with severity style, praise, nit, or any other value.
"#;

// ────────────────────────────────────────────────────────────────────────────
// ReviewSubagent
// ────────────────────────────────────────────────────────────────────────────

/// Categorías que se descartan (no llegan al aggregator).
const DISCARD_CATEGORIES: &[&str] = &["style", "praise", "nit"];

pub struct ReviewSubagent {
    pub id: ReviewerId,
    pub provider: Arc<dyn ModelProvider>,
}

impl ReviewSubagent {
    pub fn new(id: ReviewerId, provider: Arc<dyn ModelProvider>) -> Self {
        ReviewSubagent { id, provider }
    }

    /// Ejecuta el review del packet. Hasta 2 intentos si el modelo no devuelve JSON válido.
    pub async fn review(&self, packet: &ReviewPacket) -> Result<Findings, ProviderError> {
        if packet.reviewer != self.id {
            return Err(ProviderError::Other(format!(
                "Packet is for {:?} but this reviewer is {:?}",
                packet.reviewer, self.id
            )));
        }

        let system = match self.id {
            ReviewerId::LocalState => SYSTEM_LOCAL_STATE.to_string(),
            ReviewerId::SecondContract => SYSTEM_SECOND_CONTRACT.to_string(),
        };

        let user = build_user_prompt(packet);

        let req = CompletionRequest {
            system,
            user,
            temperature: 0.1,
            max_tokens: 4096,
            json_mode: true,
        };

        let mut last_err: ProviderError = ProviderError::Other("No attempt made".to_string());

        for attempt in 0..2 {
            match self.provider.complete(req.clone()).await {
                Ok(resp) => {
                    let raw = strip_markdown_fences(&resp.content);
                    match parse_findings(&self.id, &raw) {
                        Ok(findings) => return Ok(findings),
                        Err(e) => {
                            tracing::warn!(
                                "[ReviewSubagent {:?}] Attempt {} JSON parse error: {}",
                                self.id,
                                attempt + 1,
                                e
                            );
                            last_err = ProviderError::NotJson(e);
                        }
                    }
                }
                Err(e) => {
                    tracing::warn!(
                        "[ReviewSubagent {:?}] Attempt {} provider error: {}",
                        self.id,
                        attempt + 1,
                        e
                    );
                    last_err = e;
                }
            }
        }

        Err(last_err)
    }
}

// ────────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────────

fn build_user_prompt(packet: &ReviewPacket) -> String {
    let mut parts = Vec::new();

    parts.push(format!("## Diff\n```diff\n{}\n```", packet.diff));

    if !packet.slices.is_empty() {
        parts.push("## File Slices".to_string());
        for slice in &packet.slices {
            parts.push(format!(
                "### {} (lines {}-{})\n```\n{}\n```",
                slice.path, slice.start_line, slice.end_line, slice.content
            ));
        }
    }

    parts.join("\n\n")
}

/// Quita bloques de código markdown antes de parsear.
fn strip_markdown_fences(s: &str) -> String {
    let s = s.trim();
    // Quitar ```json ... ``` o ``` ... ```
    if let Some(after_open) = s.strip_prefix("```json") {
        if let Some(inner) = after_open.strip_suffix("```") {
            return inner.trim().to_string();
        }
    }
    if let Some(after_open) = s.strip_prefix("```") {
        if let Some(inner) = after_open.strip_suffix("```") {
            return inner.trim().to_string();
        }
    }
    s.to_string()
}

fn parse_findings(reviewer: &ReviewerId, raw: &str) -> Result<Findings, String> {
    let v: serde_json::Value =
        serde_json::from_str(raw).map_err(|e| format!("JSON parse: {e} | raw: {raw}"))?;

    let issues_arr = v["issues"]
        .as_array()
        .ok_or_else(|| "Missing 'issues' array".to_string())?;

    let mut issues: Vec<Issue> = Vec::new();

    for item in issues_arr {
        // Severidad
        let sev_str = item["severity"].as_str().unwrap_or("").to_lowercase();
        let severity = match sev_str.as_str() {
            "blocker" => Severity::Blocker,
            "major" => Severity::Major,
            "minor" => Severity::Minor,
            _ => {
                // Descartar severidades desconocidas (style, praise, nit, etc.)
                continue;
            }
        };

        // Categoría — descartar explícitamente style/praise/nit
        let category = item["category"].as_str().unwrap_or("").to_string();
        if DISCARD_CATEGORIES
            .iter()
            .any(|d| category.to_lowercase().contains(d))
        {
            continue;
        }

        issues.push(Issue {
            severity,
            category,
            file: item["file"].as_str().unwrap_or("").to_string(),
            line: item["line"].as_u64().unwrap_or(0) as u32,
            title: item["title"].as_str().unwrap_or("").to_string(),
            why: item["why"].as_str().unwrap_or("").to_string(),
            evidence: item["evidence"].as_str().unwrap_or("").to_string(),
            suggestion: item["suggestion"].as_str().unwrap_or("").to_string(),
        });
    }

    Ok(Findings {
        reviewer: reviewer.clone(),
        issues,
    })
}
