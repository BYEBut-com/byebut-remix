//! Fetch real prior-art entries from Google Patents (public XHR endpoint).
//!
//! Google Patents indexes USPTO, EPO, WIPO and other authorities — this is
//! the bridge between the offline seed corpus and a real patent dataset.
//! Results are stored as `PriorArtEntry` JSON so they plug directly into
//! `--corpus`.
//!
//! The endpoint is public and unauthenticated:
//! `GET https://patents.google.com/xhr/query?url=q%3D<query>&exp=`

use super::PriorArtEntry;
use anyhow::{Context, Result};
use serde::Deserialize;
use std::collections::HashSet;
use std::time::Duration;

const STOPWORDS: &[&str] = &[
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
    "has", "have", "had", "not", "but", "all", "can", "may", "one", "its",
    "into", "over", "under", "each", "such", "than", "them", "they", "will",
    "would", "there", "their", "what", "when", "where", "which", "while",
    "method", "system", "apparatus", "device", "using", "based", "via",
];

#[derive(Deserialize)]
struct XhrResponse {
    results: Option<XhrResults>,
}

#[derive(Deserialize)]
struct XhrResults {
    #[serde(default)]
    cluster: Vec<XhrCluster>,
}

#[derive(Deserialize)]
struct XhrCluster {
    #[serde(default)]
    result: Vec<XhrResult>,
}

#[derive(Deserialize)]
struct XhrResult {
    patent: Option<XhrPatent>,
}

#[derive(Deserialize)]
struct XhrPatent {
    #[serde(default)]
    publication_number: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    snippet: String,
    #[serde(default)]
    assignee: String,
}

/// Strip HTML tags and decode the small entity set Google Patents emits.
fn clean_text(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut in_tag = false;
    let mut chars = html.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if in_tag => {}
            '&' => {
                let mut ent = String::new();
                for c2 in chars.by_ref() {
                    if c2 == ';' || ent.len() > 10 {
                        break;
                    }
                    ent.push(c2);
                }
                out.push_str(match ent.as_str() {
                    "amp" => "&",
                    "lt" => "<",
                    "gt" => ">",
                    "quot" => "\"",
                    "apos" | "#39" => "'",
                    "nbsp" => " ",
                    "hellip" => "...",
                    _ => " ",
                });
            }
            c => out.push(c),
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Extract lowercase keyword candidates (len ≥ 4, non-stopword), deduped,
/// capped at `max`.
fn keywords_of_text(text: &str, max: usize) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for tok in text.to_lowercase().split(|c: char| !c.is_alphanumeric()) {
        if tok.len() >= 4 && !STOPWORDS.contains(&tok) && seen.insert(tok.to_string()) {
            out.push(tok.to_string());
            if out.len() >= max {
                break;
            }
        }
    }
    out
}

fn patent_to_entry(p: &XhrPatent) -> Option<PriorArtEntry> {
    if p.publication_number.is_empty() {
        return None;
    }
    let title = clean_text(&p.title);
    let snippet = clean_text(&p.snippet);
    let abstract_text: String = snippet.chars().take(600).collect();
    let mut kw_text = format!("{} {} {}", title, snippet, p.assignee);
    kw_text.make_ascii_lowercase();
    Some(PriorArtEntry {
        id: format!("GP-{}", p.publication_number),
        title,
        cpc_codes: Vec::new(),
        keywords: keywords_of_text(&kw_text, 14),
        abstract_text,
    })
}

/// Query Google Patents for `query` and return parsed entries.
/// Each query returns the first results page (~10 patents).
///
/// `before` is an optional Google Patents date cursor (e.g.
/// `"20200101"`) that restricts results to patents with priority date
/// before that day — used for deep paging since the endpoint ignores
/// numeric page params.
pub fn search(
    client: &reqwest::blocking::Client,
    query: &str,
    before: Option<&str>,
) -> Result<Vec<PriorArtEntry>> {
    let q = match before {
        Some(d) => format!("{} before:priority:{}", query, d),
        None => query.to_string(),
    };
    let url = format!(
        "https://patents.google.com/xhr/query?url=q%3D{}&exp=",
        url_encode(&q)
    );

    // Google Patents rate-limits bursts with 503s — retry with backoff.
    let mut last_err = None;
    for attempt in 0..4 {
        if attempt > 0 {
            std::thread::sleep(std::time::Duration::from_secs(5 * attempt as u64));
        }
        let result = client
            .get(&url)
            .header("User-Agent", "patent-forge/0.1 (prior-art corpus builder)")
            .send()
            .and_then(|r| r.error_for_status())
            .and_then(|r| r.json::<XhrResponse>());
        match result {
            Ok(resp) => {
                let mut out = Vec::new();
                if let Some(results) = resp.results {
                    for cluster in results.cluster {
                        for r in cluster.result {
                            if let Some(p) = r.patent {
                                if let Some(e) = patent_to_entry(&p) {
                                    out.push(e);
                                }
                            }
                        }
                    }
                }
                return Ok(out);
            }
            Err(e) => last_err = Some(e),
        }
    }
    Err(last_err.unwrap())
        .with_context(|| format!("Google Patents query '{q}' after retries"))
}

/// Percent-encode a query for the `url=` parameter (keeps it simple:
/// alphanumerics and a few safe chars pass through, rest → %XX).
fn url_encode(s: &str) -> String {
    let mut out = String::with_capacity(s.len() * 3);
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b' ' | b'+' | b'"' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

/// Build an HTTP client with a sane timeout for corpus fetching.
pub fn client() -> Result<reqwest::blocking::Client> {
    reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .context("building HTTP client")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_text_strips_markup_and_entities() {
        assert_eq!(
            clean_text(" Method for <b>reducing</b> false &hellip; positives &amp; more "),
            "Method for reducing false ... positives & more"
        );
    }

    #[test]
    fn keywords_skip_stopwords() {
        let kw = keywords_of_text("the method and system for using encryption", 10);
        assert!(kw.contains(&"method".to_string()) == false || kw.contains(&"encryption".to_string()));
        assert!(kw.iter().all(|k| !STOPWORDS.contains(&k.as_str())));
    }

    #[test]
    fn url_encode_keeps_spaces() {
        assert_eq!(url_encode("code search"), "code search");
        assert!(url_encode("a&b").contains('%'));
    }
}
