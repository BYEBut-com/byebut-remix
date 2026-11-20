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
    crate::egress::log_str("patents.google.com", "google-patents-search", &q);

    // Rotate realistic browser UAs — reduces bot-pattern detection.
    const USER_AGENTS: &[&str] = &[
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        "Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0",
    ];

    // Rate-limit backoff schedule (seconds): 1min → 2min → 4min, then stop.
    // Transient errors get short retries instead.
    const RATE_LIMIT_BACKOFF: &[u64] = &[60, 120, 240];
    const TRANSIENT_BACKOFF: &[u64] = &[5, 15];

    let ua = USER_AGENTS
        [std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.subsec_nanos() as usize)
            .unwrap_or(0)
            % USER_AGENTS.len()];

    let mut rate_limit_retries = 0usize;
    let mut transient_retries = 0usize;
    loop {
        let resp = client
            .get(&url)
            .header("User-Agent", ua)
            .header("Accept", "application/json")
            .send();

        let status = match &resp {
            Ok(r) => Some(r.status()),
            Err(_) => None,
        };

        // Rate limited (429/503): exponential backoff, then give up so the
        // caller can resume later instead of hammering a banned IP.
        if matches!(status, Some(s) if s.as_u16() == 429 || s.as_u16() == 503) {
            if rate_limit_retries >= RATE_LIMIT_BACKOFF.len() {
                anyhow::bail!(
                    "Google Patents rate-limited '{q}' persistently — \
                     aborting to protect the IP; retry in ~1h"
                );
            }
            let wait = RATE_LIMIT_BACKOFF[rate_limit_retries];
            rate_limit_retries += 1;
            eprintln!("[corpus-fetch] 503/429 — backing off {wait}s (attempt {rate_limit_retries})");
            std::thread::sleep(std::time::Duration::from_secs(wait));
            continue;
        }

        let resp = match resp {
            Ok(r) => r,
            Err(e) => {
                if transient_retries < TRANSIENT_BACKOFF.len() {
                    let wait = TRANSIENT_BACKOFF[transient_retries];
                    transient_retries += 1;
                    std::thread::sleep(std::time::Duration::from_secs(wait));
                    continue;
                }
                return Err(e).with_context(|| format!("Google Patents query '{q}'"));
            }
        };

        let resp = match resp.error_for_status() {
            Ok(r) => r,
            Err(e) => {
                if transient_retries < TRANSIENT_BACKOFF.len() {
                    let wait = TRANSIENT_BACKOFF[transient_retries];
                    transient_retries += 1;
                    std::thread::sleep(std::time::Duration::from_secs(wait));
                    continue;
                }
                return Err(e).with_context(|| format!("Google Patents status for '{q}'"));
            }
        };

        let parsed: XhrResponse = resp
            .json()
            .with_context(|| format!("Google Patents JSON for '{q}'"))?;

        let mut out = Vec::new();
        if let Some(results) = parsed.results {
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
        .timeout(Duration::from_secs(60))
        .build()
        .context("building HTTP client")
}

// ---------- EPO OPS provider (official API, free tier) ----------
//
// Auth: OAuth2 client_credentials against
//   POST https://ops.epo.org/3.2/auth/accesstoken
// Search: GET https://ops.epo.org/3.2/rest-services/published-data/search
//   ?q=<CQL>&Range=1-N  →  St.36 XML (`exchange-document` records).
// Credentials: free registration at developers.epo.org, provided via env
//   PATENT_FORGE_EPO_KEY / PATENT_FORGE_EPO_SECRET.

const EPO_AUTH_URL: &str = "https://ops.epo.org/3.2/auth/accesstoken";
const EPO_SEARCH_URL: &str = "https://ops.epo.org/3.2/rest-services/published-data/search";

/// Obtain an EPO OPS OAuth2 access token (valid ~20 min).
pub fn epo_access_token(
    client: &reqwest::blocking::Client,
    key: &str,
    secret: &str,
) -> Result<String> {
    #[derive(Deserialize)]
    struct TokenResp {
        access_token: String,
    }
    crate::egress::log_str(
        crate::egress::host_of(EPO_AUTH_URL),
        "epo-oauth-token",
        "grant_type=client_credentials",
    );
    let resp: TokenResp = client
        .post(EPO_AUTH_URL)
        .basic_auth(key, Some(secret))
        .form(&[("grant_type", "client_credentials")])
        .send()
        .context("EPO OPS token request")?
        .error_for_status()
        .context("EPO OPS token status (check PATENT_FORGE_EPO_KEY/SECRET)")?
        .json()
        .context("EPO OPS token JSON")?;
    Ok(resp.access_token)
}

/// Extract the first `<tag>` inner text of an XML fragment.
fn xml_tag<'a>(xml: &'a str, tag: &str) -> Option<&'a str> {
    let open = format!("<{tag}");
    let start = xml.find(&open)?;
    let rest = &xml[start..];
    let close = rest.find(&format!("</{tag}>"))?;
    let inner_start = rest[open.len()..].find('>')? + open.len() + 1;
    Some(&rest[inner_start..close])
}

/// Parse one St.36 `exchange-document` chunk into a PriorArtEntry.
fn exchange_doc_to_entry(chunk: &str) -> Option<PriorArtEntry> {
    // First <publication-reference> block → country + doc-number + kind.
    let pub_ref = {
        let s = chunk.find("<publication-reference")?;
        let rest = &chunk[s..];
        let e = rest.find("</publication-reference>")?;
        &rest[..e]
    };
    let country = xml_tag(pub_ref, "country").unwrap_or("").trim().to_string();
    let doc_number = xml_tag(pub_ref, "doc-number")?.trim().to_string();
    let kind = xml_tag(pub_ref, "kind").unwrap_or("").trim().to_string();
    if doc_number.is_empty() {
        return None;
    }

    let title = xml_tag(chunk, "invention-title")
        .map(clean_text)
        .unwrap_or_default();

    // Abstract: join all <p> inside <abstract>.
    let abstract_text = xml_tag(chunk, "abstract")
        .map(|abs| {
            let mut parts = Vec::new();
            let mut rest = abs;
            while let Some(s) = rest.find("<p") {
                let after = &rest[s..];
                if let Some(gt) = after.find('>') {
                    if let Some(e) = after[gt..].find("</p>") {
                        parts.push(clean_text(&after[gt + 1..gt + e]));
                        rest = &after[gt + e + 4..];
                        continue;
                    }
                }
                break;
            }
            parts.join(" ")
        })
        .unwrap_or_default();
    let abstract_text: String = abstract_text.chars().take(600).collect();

    let kw_text = format!("{} {}", title, abstract_text).to_lowercase();
    Some(PriorArtEntry {
        id: format!("EPO-{}{}{}", country, doc_number, kind),
        title: if title.is_empty() {
            format!("{}{}{}", country, doc_number, kind)
        } else {
            title
        },
        cpc_codes: Vec::new(),
        keywords: keywords_of_text(&kw_text, 14),
        abstract_text,
    })
}

/// Search EPO OPS published-data with a CQL query (e.g. `ti="machine
/// learning"`, `pn=US11620389`, `pa=ibm`). Returns up to `range` results.
pub fn search_epo(
    client: &reqwest::blocking::Client,
    token: &str,
    cql: &str,
    range: &str,
) -> Result<Vec<PriorArtEntry>> {
    let url = format!(
        "{}?q={}&Range={}",
        EPO_SEARCH_URL,
        url_encode(cql),
        range
    );
    crate::egress::log_str(
        crate::egress::host_of(EPO_SEARCH_URL),
        "epo-ops-search",
        cql,
    );
    let xml = client
        .get(&url)
        .header("Authorization", format!("Bearer {token}"))
        .header("Accept", "application/xml")
        .send()
        .context("EPO OPS search request")?
        .error_for_status()
        .context("EPO OPS search status")?
        .text()
        .context("EPO OPS search body")?;

    let mut out = Vec::new();
    for chunk in xml.split("<exchange-document").skip(1) {
        let end = chunk.find("</exchange-document>").unwrap_or(chunk.len());
        if let Some(e) = exchange_doc_to_entry(&chunk[..end]) {
            out.push(e);
        }
    }
    Ok(out)
}

// ---------- Non-patent literature providers (free, no API key) ----------
//
// The real novelty killer is usually a paper, not another patent. These
// providers pull academic prior art into the same PriorArtEntry format so
// `--corpus` / `--expand-corpus` can compare inventions against the
// literature too.
//
// - Semantic Scholar: https://api.semanticscholar.org/graph/v1/paper/search
//   (free, ~1 req/s shared pool; 429 → caller should back off)
// - arXiv: http://export.arxiv.org/api/query (Atom XML, free)

const S2_SEARCH_URL: &str =
    "https://api.semanticscholar.org/graph/v1/paper/search";
const ARXIV_SEARCH_URL: &str = "https://export.arxiv.org/api/query";

#[derive(Deserialize)]
struct S2Response {
    #[serde(default)]
    data: Vec<S2Paper>,
}

#[derive(Deserialize)]
struct S2Paper {
    #[serde(default)]
    paper_id: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    abstract_text: Option<String>,
    #[serde(default)]
    #[allow(dead_code)]
    year: Option<i64>,
    #[serde(default)]
    external_ids: Option<S2ExternalIds>,
}

#[derive(Deserialize)]
#[allow(non_snake_case)]
struct S2ExternalIds {
    #[serde(default)]
    ArXiv: Option<String>,
    #[serde(default)]
    DOI: Option<String>,
    #[serde(default)]
    #[allow(dead_code)]
    CorpusId: Option<i64>,
}

fn s2_to_entry(p: &S2Paper) -> Option<PriorArtEntry> {
    if p.paper_id.is_empty() && p.title.is_empty() {
        return None;
    }
    let abstract_text: String = p
        .abstract_text
        .as_deref()
        .unwrap_or("")
        .chars()
        .take(600)
        .collect();
    let kw_text = format!("{} {}", p.title, abstract_text).to_lowercase();
    let id = p
        .external_ids
        .as_ref()
        .and_then(|e| e.DOI.clone().or_else(|| e.ArXiv.clone()))
        .unwrap_or_else(|| p.paper_id.clone());
    Some(PriorArtEntry {
        id: format!("S2-{}", if id.is_empty() { p.paper_id.clone() } else { id }),
        title: p.title.clone(),
        cpc_codes: Vec::new(),
        keywords: keywords_of_text(&kw_text, 14),
        abstract_text,
    })
}

/// Search Semantic Scholar for `query` (up to `limit` papers).
pub fn search_semantic_scholar(
    client: &reqwest::blocking::Client,
    query: &str,
    limit: usize,
) -> Result<Vec<PriorArtEntry>> {
    let url = format!(
        "{}?query={}&limit={}&fields=title,abstract,year,externalIds,openAccessPdf",
        S2_SEARCH_URL,
        url_encode(query),
        limit
    );
    crate::egress::log_str(
        crate::egress::host_of(S2_SEARCH_URL),
        "semantic-scholar-search",
        query,
    );
    let resp: S2Response = client
        .get(&url)
        .header("User-Agent", "patent-forge/0.1 (research)")
        .send()
        .context("Semantic Scholar request")?
        .error_for_status()
        .context("Semantic Scholar status (429 = rate limited, retry later)")?
        .json()
        .context("Semantic Scholar JSON")?;
    Ok(resp.data.iter().filter_map(s2_to_entry).collect())
}

/// Minimal Atom entry extraction for arXiv responses.
fn atom_entries(xml: &str) -> Vec<(String, String, String)> {
    // Returns (id, title, summary) per <entry>.
    let mut out = Vec::new();
    for chunk in xml.split("<entry>").skip(1) {
        let end = chunk.find("</entry>").unwrap_or(chunk.len());
        let e = &chunk[..end];
        let id = xml_tag(e, "id").unwrap_or("").trim().to_string();
        let title = xml_tag(e, "title").map(clean_text).unwrap_or_default();
        let summary = xml_tag(e, "summary").map(clean_text).unwrap_or_default();
        if !id.is_empty() {
            out.push((id, title, summary));
        }
    }
    out
}

/// Search arXiv for `query` (all fields). Returns up to `limit` papers.
pub fn search_arxiv(
    client: &reqwest::blocking::Client,
    query: &str,
    limit: usize,
) -> Result<Vec<PriorArtEntry>> {
    let url = format!(
        "{}?search_query={}&start=0&max_results={}&sortBy=relevance",
        ARXIV_SEARCH_URL,
        url_encode(&format!("all:{}", query.replace('"', ""))),
        limit
    );
    crate::egress::log_str(
        crate::egress::host_of(ARXIV_SEARCH_URL),
        "arxiv-search",
        query,
    );
    let xml = client
        .get(&url)
        .header("User-Agent", "patent-forge/0.1 (mailto:research@example.com)")
        .send()
        .context("arXiv request")?
        .error_for_status()
        .context("arXiv status")?
        .text()
        .context("arXiv body")?;
    let mut out = Vec::new();
    for (id, title, summary) in atom_entries(&xml).into_iter().take(limit) {
        let abstract_text: String = summary.chars().take(600).collect();
        let kw_text = format!("{} {}", title, abstract_text).to_lowercase();
        out.push(PriorArtEntry {
            id: format!("ARXIV-{}", id.rsplit('/').next().unwrap_or(&id)),
            title,
            cpc_codes: Vec::new(),
            keywords: keywords_of_text(&kw_text, 14),
            abstract_text,
        });
    }
    Ok(out)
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
