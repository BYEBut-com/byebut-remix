//! Egress audit ledger — proof of what left the machine.
//!
//! Every outbound network call made by Patent Forge (Ollama embeddings/LLM,
//! prior-art providers, TSA timestamping) appends one JSON line to
//! `egress-log.jsonl` inside the scan output directory. Each record carries
//! the destination, the purpose, a timestamp and the SHA-256 of the exact
//! payload sent — never the payload itself. A client can audit the log to
//! verify that no source code left their machine.
//!
//! Offline mode: `PATENT_FORGE_OFFLINE=1` (or `--offline` on `scan`) disables
//! ambient egress — the Ollama probe is skipped (hashing embedder is used),
//! `--expand-corpus` is ignored, and non-localhost LLM endpoints are refused.
//! Explicitly requested egress (e.g. `--tsa-url`, `corpus-fetch`) still runs
//! but is always logged.

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

/// Process-wide log directory, initialized by `run_scan` to the artifact dir.
static LOG_DIR: OnceLock<PathBuf> = OnceLock::new();

#[derive(Debug, Serialize)]
pub struct EgressRecord {
    /// RFC 3339 timestamp of the outbound call.
    pub ts: String,
    /// Destination host (or full URL for non-HTTP payloads).
    pub destination: String,
    /// Why the call was made (e.g. "ollama-embeddings", "google-patents").
    pub purpose: String,
    /// SHA-256 hex of the exact bytes sent.
    pub payload_sha256: String,
    /// Payload size in bytes.
    pub payload_bytes: usize,
}

/// True when `PATENT_FORGE_OFFLINE` requests air-gap operation.
pub fn offline() -> bool {
    matches!(
        std::env::var("PATENT_FORGE_OFFLINE").ok().as_deref(),
        Some("1" | "true" | "on" | "yes")
    )
}

/// Point the ledger at `dir` (called once per scan; later calls are no-ops).
/// Creates the file immediately — an empty ledger is itself proof that
/// nothing left the machine during the run.
pub fn init_log_dir(dir: &Path) {
    let path = dir.join("egress-log.jsonl");
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = std::fs::OpenOptions::new().create(true).append(true).open(&path);
    let _ = LOG_DIR.set(path);
}

fn log_path() -> PathBuf {
    LOG_DIR
        .get()
        .cloned()
        .unwrap_or_else(|| PathBuf::from(".patent-forge").join("egress-log.jsonl"))
}

/// Append one egress record. Never fails the pipeline — audit must not break
/// the analysis it describes.
pub fn log(destination: impl AsRef<str>, purpose: &str, payload: &[u8]) {
    let rec = EgressRecord {
        ts: chrono::Utc::now().to_rfc3339(),
        destination: destination.as_ref().to_string(),
        purpose: purpose.to_string(),
        payload_sha256: hex::encode(Sha256::digest(payload)),
        payload_bytes: payload.len(),
    };
    let path = log_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
        use std::io::Write;
        let _ = writeln!(f, "{}", serde_json::to_string(&rec).unwrap_or_default());
    }
}

/// Convenience: log a UTF-8 payload (queries, prompts, JSON bodies).
pub fn log_str(destination: impl AsRef<str>, purpose: &str, payload: &str) {
    log(destination, purpose, payload.as_bytes());
}

/// Host portion of a URL (`https://api.example.com:8080/x` → `api.example.com`).
pub fn host_of(url: &str) -> String {
    let no_scheme = url.split("://").nth(1).unwrap_or(url);
    let authority = no_scheme.split('/').next().unwrap_or(no_scheme);
    // Strip credentials and port.
    let host = authority
        .rsplit('@')
        .next()
        .unwrap_or(authority)
        .trim_start_matches('[')
        .split(':')
        .next()
        .unwrap_or(authority)
        .trim_end_matches(']');
    host.to_string()
}

/// True for loopback destinations — the only endpoints allowed in offline
/// mode without explicit user opt-in.
pub fn is_local(url: &str) -> bool {
    let h = host_of(url).to_lowercase();
    h == "localhost" || h == "127.0.0.1" || h == "::1" || h.ends_with(".localhost")
}

/// Loud warning when an LLM/embed endpoint is not loopback — its payloads
/// (signatures, doc comments, claim text) leave the machine.
pub fn warn_if_remote(base_url: &str, what: &str) {
    if !is_local(base_url) {
        eprintln!(
            "[patent-forge] WARNING: {what} endpoint {base_url} is NOT local — \
             invariant signatures/doc-comments will leave this machine. \
             Set PATENT_FORGE_OFFLINE=1 or point it at localhost."
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn host_and_local_detection() {
        assert_eq!(host_of("http://localhost:11434/api/embed"), "localhost");
        assert!(is_local("http://127.0.0.1:11434"));
        assert!(is_local("http://ollama.localhost:11434"));
        assert!(!is_local("https://api.semanticscholar.org/graph/v1/paper/search"));
    }

    #[test]
    fn log_writes_jsonl() {
        let dir = std::env::temp_dir().join(format!("pf-egress-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        // Point the ledger manually for the test.
        let _ = LOG_DIR.set(dir.join("egress-log.jsonl"));
        log("https://example.com", "test", b"payload");
        let body = std::fs::read_to_string(dir.join("egress-log.jsonl")).unwrap();
        assert!(body.contains("example.com"));
        assert!(body.contains("test"));
        assert!(body.contains(&hex::encode(Sha256::digest(b"payload"))));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
