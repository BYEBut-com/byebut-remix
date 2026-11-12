//! Loads the prior-art corpus. The crate embeds a seed corpus
//! (`data/prior_art_seed.json`) so the MVP works fully offline; a real
//! USPTO/EPO dataset can be supplied via `load_from_path`.

use super::PriorArtEntry;
use anyhow::{Context, Result};

/// Seed corpus bundled with the crate (placeholder entries until the real
/// patent dataset lands in Phase 2).
pub const SEED_CORPUS_JSON: &str = include_str!("../../data/prior_art_seed.json");

/// Load the embedded seed corpus.
pub fn load_seed() -> Result<Vec<PriorArtEntry>> {
    parse_corpus(SEED_CORPUS_JSON)
}

/// Load a corpus from a JSON file (array of `PriorArtEntry`), a `.jsonl`
/// file (one entry per line), or a **directory** containing any mix of
/// `.json`/`.jsonl` corpus files (merged in sorted order).
pub fn load_from_path(path: &std::path::Path) -> Result<Vec<PriorArtEntry>> {
    if path.is_dir() {
        return load_dir(path);
    }
    let text = std::fs::read_to_string(path)
        .with_context(|| format!("reading corpus {}", path.display()))?;
    if path.extension().is_some_and(|e| e == "jsonl") {
        return parse_jsonl(&text);
    }
    parse_corpus(&text)
}

/// Merge every `.json` (array) and `.jsonl` (one-per-line) file in a dir.
fn load_dir(dir: &std::path::Path) -> Result<Vec<PriorArtEntry>> {
    let mut paths: Vec<_> = std::fs::read_dir(dir)
        .with_context(|| format!("reading corpus dir {}", dir.display()))?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            matches!(
                p.extension().and_then(|e| e.to_str()),
                Some("json") | Some("jsonl")
            )
        })
        .collect();
    paths.sort();
    let mut out = Vec::new();
    for p in paths {
        out.extend(load_from_path(&p)?);
    }
    Ok(out)
}

fn parse_jsonl(text: &str) -> Result<Vec<PriorArtEntry>> {
    text.lines()
        .filter(|l| !l.trim().is_empty())
        .map(|l| {
            serde_json::from_str(l).context("parsing prior-art corpus JSONL line")
        })
        .collect()
}

fn parse_corpus(text: &str) -> Result<Vec<PriorArtEntry>> {
    let entries: Vec<PriorArtEntry> =
        serde_json::from_str(text).context("parsing prior-art corpus JSON")?;
    Ok(entries)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seed_corpus_parses() {
        let corpus = load_seed().unwrap();
        assert!(!corpus.is_empty());
        assert!(corpus.iter().all(|e| !e.id.is_empty()));
    }
}
