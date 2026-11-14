//! Web Research Client - Investigación web real para el Prediction Engine
//!
//! Consulta APIs JSON públicas y gratuitas para obtener señales reales sobre
//! un tema: HackerNews Algolia, Wikipedia, arXiv, DuckDuckGo Instant Answers,
//! GitHub (metadata + READMEs), Semantic Scholar y OpenAlex.
//! Cada fuente devuelta es un `DataSource` validado con `retrieval_date` real —
//! el validation layer puede entonces pasar de `InsufficientData` a un estado
//! fundamentado en evidencia.
//!
//! Diseño: mejor esfuerzo por fuente — si una API falla o no responde dentro
//! del timeout, se salta y se siguen las demás. Nunca inventa datos: solo
//! reporta lo que la fuente devolvió.

use chrono::Utc;
use serde::Deserialize;

use super::validation::DataSource;

const TIMEOUT_SECS: u64 = 12;
const MAX_SOURCES_PER_PROVIDER: usize = 1;

/// Cliente de investigación web (async, reqwest).
#[derive(Clone)]
pub struct WebResearchClient {
    http: reqwest::Client,
}

#[derive(Debug, Deserialize)]
struct HnSearchResponse {
    #[serde(default, rename = "nbHits")]
    nb_hits: u64,
    #[serde(default)]
    hits: Vec<HnHit>,
}

#[derive(Debug, Deserialize)]
struct HnHit {
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    points: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct WikiSearchResponse {
    #[serde(default)]
    query: WikiQuery,
}

#[derive(Debug, Default, Deserialize)]
struct WikiQuery {
    #[serde(default)]
    search: Vec<WikiSearchHit>,
}

#[derive(Debug, Deserialize)]
struct WikiSearchHit {
    #[serde(default)]
    title: String,
    #[serde(default)]
    snippet: String,
}

#[derive(Debug, Deserialize)]
struct ArxivFeed {
    #[serde(default, rename = "entry")]
    entries: Vec<ArxivEntry>,
}

#[derive(Debug, Deserialize)]
struct ArxivEntry {
    #[serde(default, rename = "title")]
    title: Option<String>,
    #[serde(default, rename = "summary")]
    summary: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GhSearchResponse {
    #[serde(default)]
    total_count: u64,
    #[serde(default)]
    items: Vec<GhRepo>,
}

#[derive(Debug, Deserialize)]
struct GhRepo {
    #[serde(default)]
    full_name: String,
    #[serde(default)]
    stargazers_count: u64,
    #[serde(default)]
    description: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RedditSearchResponse {
    #[serde(default)]
    data: RedditData,
}

#[derive(Debug, Default, Deserialize)]
struct RedditData {
    #[serde(default)]
    children: Vec<RedditChild>,
}

#[derive(Debug, Deserialize)]
struct RedditChild {
    #[serde(default)]
    data: RedditPost,
}

#[derive(Debug, Default, Deserialize)]
struct RedditPost {
    #[serde(default)]
    title: String,
    #[serde(default)]
    score: i64,
    #[serde(default)]
    subreddit: String,
}

#[derive(Debug, Deserialize)]
struct SeSearchResponse {
    #[serde(default)]
    items: Vec<SeQuestion>,
}

#[derive(Debug, Deserialize)]
struct SeQuestion {
    #[serde(default)]
    title: String,
    #[serde(default)]
    score: i64,
    #[serde(default)]
    answer_count: i64,
}

#[derive(Debug, Deserialize)]
struct DdgResponse {
    #[serde(default)]
    abstract_text: String,
    #[serde(default)]
    heading: String,
    #[serde(default)]
    abstract_url: String,
}

#[derive(Debug, Deserialize)]
struct SsResponse {
    #[serde(default)]
    total: u64,
    #[serde(default)]
    data: Vec<SsPaper>,
}

#[derive(Debug, Deserialize)]
struct SsPaper {
    #[serde(default)]
    title: Option<String>,
    #[serde(default, rename = "abstract")]
    abstract_text: Option<String>,
    #[serde(default)]
    year: Option<i64>,
    #[serde(default)]
    url: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OpenAlexResponse {
    #[serde(default)]
    meta: OpenAlexMeta,
    #[serde(default)]
    results: Vec<OpenAlexWork>,
}

#[derive(Debug, Default, Deserialize)]
struct OpenAlexMeta {
    #[serde(default)]
    count: u64,
}

#[derive(Debug, Deserialize)]
struct OpenAlexWork {
    #[serde(default)]
    display_name: Option<String>,
    #[serde(default)]
    publication_year: Option<i64>,
    #[serde(default)]
    doi: Option<String>,
}

impl WebResearchClient {
    pub fn new() -> Self {
        let http = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(TIMEOUT_SECS))
            .user_agent("byebut-prediction-sidecar/1.0 (research; contact: support@byebut.com)")
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        Self { http }
    }

    /// Investiga un tema libre y devuelve las fuentes con datos reales
    /// recuperados. Nunca devuelve fuentes vacías.
    ///
    /// Las APIs de research rinden mejor con keywords en inglés que con
    /// oraciones completas (especialmente en español) — la query se
    /// normaliza a keywords significativas antes de consultar.
    pub async fn research(&self, query: &str) -> Vec<DataSource> {
        let raw = query.trim();
        if raw.is_empty() {
            return Vec::new();
        }
        let q = keyword_query(raw);
        let q = q.as_str();

        let mut sources = Vec::new();

        // Las consultas son independientes — join_all paraleliza
        let (hn, wiki, arxiv, ddg, gh, reddit, se, ss, oa, ghr) = tokio::join!(
            self.hackernews(q),
            self.wikipedia(q),
            self.arxiv(q),
            self.duckduckgo(q),
            self.github_repos(q),
            self.reddit(q),
            self.stackexchange(q),
            self.semanticscholar(q),
            self.openalex(q),
            self.github_readmes(q),
        );

        for result in [hn, wiki, arxiv, ddg, gh, reddit, se, ss, oa, ghr]
            .into_iter()
            .flatten()
        {
            if sources.len() >= MAX_SOURCES_PER_PROVIDER * 10 {
                break;
            }
            sources.push(result);
        }

        sources
    }

    /// GitHub Search API — repos relevantes ordenados por estrellas.
    /// Sin auth: rate limit bajo (10 req/min) pero suficiente para research.
    async fn github_repos(&self, query: &str) -> Option<DataSource> {
        let url = format!(
            "https://api.github.com/search/repositories?q={}&sort=stars&order=desc&per_page=5",
            urlencoding(query)
        );
        let body: GhSearchResponse = self
            .http
            .get(&url)
            .header("Accept", "application/vnd.github+json")
            .send()
            .await
            .ok()?
            .json()
            .await
            .ok()?;

        if body.total_count == 0 || body.items.is_empty() {
            return None;
        }

        let mut data_points = vec![format!("github_repos_found: {}", body.total_count)];
        for item in body.items.iter().take(5) {
            data_points.push(format!(
                "github_repo: \"{}\" ★{} — {}",
                item.full_name,
                item.stargazers_count,
                item.description.as_deref().unwrap_or("")
            ));
        }

        Some(DataSource {
            name: "GitHub Search API".to_string(),
            url,
            retrieval_date: Utc::now(),
            data_points,
            is_validated: true,
        })
    }

    /// Reddit search JSON — señal de comunidad (best-effort, puede 403).
    async fn reddit(&self, query: &str) -> Option<DataSource> {
        let url = format!(
            "https://www.reddit.com/search.json?q={}&sort=relevance&limit=5&t=year",
            urlencoding(query)
        );
        let body: RedditSearchResponse = self.fetch_json(&url).await?;

        let children = &body.data.children;
        if children.is_empty() {
            return None;
        }

        let mut data_points = vec![format!("reddit_posts_found: {}", children.len())];
        for child in children.iter().take(5) {
            let d = &child.data;
            data_points.push(format!(
                "reddit_post: r/{} \"{}\" ({} pts)",
                d.subreddit, d.title, d.score
            ));
        }

        Some(DataSource {
            name: "Reddit Search".to_string(),
            url,
            retrieval_date: Utc::now(),
            data_points,
            is_validated: true,
        })
    }

    /// Stack Exchange API — preguntas técnicas (ideal para temas de código).
    async fn stackexchange(&self, query: &str) -> Option<DataSource> {
        let url = format!(
            "https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q={}&site=stackoverflow&pagesize=5",
            urlencoding(query)
        );
        let body: SeSearchResponse = self.fetch_json(&url).await?;

        if body.items.is_empty() {
            return None;
        }

        let mut data_points = vec![format!("stackexchange_questions: {}", body.items.len())];
        for item in body.items.iter().take(5) {
            data_points.push(format!(
                "se_question: \"{}\" ({} pts, {} answers)",
                item.title, item.score, item.answer_count
            ));
        }

        Some(DataSource {
            name: "Stack Exchange API".to_string(),
            url,
            retrieval_date: Utc::now(),
            data_points,
            is_validated: true,
        })
    }

    /// GET JSON con logging de fallos — nunca paniquea, devuelve None.
    async fn fetch_json<T: serde::de::DeserializeOwned>(&self, url: &str) -> Option<T> {
        match self.http.get(url).send().await {
            Ok(resp) => {
                if !resp.status().is_success() {
                    tracing::warn!("[WebResearch] HTTP {} for {}", resp.status(), url);
                    return None;
                }
                match resp.json::<T>().await {
                    Ok(v) => Some(v),
                    Err(e) => {
                        tracing::warn!("[WebResearch] JSON parse failed for {}: {}", url, e);
                        None
                    }
                }
            }
            Err(e) => {
                tracing::warn!("[WebResearch] request failed for {}: {}", url, e);
                None
            }
        }
    }

    /// HackerNews Algolia — señal de interés de la comunidad tech.
    async fn hackernews(&self, query: &str) -> Option<DataSource> {
        let url = format!(
            "https://hn.algolia.com/api/v1/search?query={}&tags=story&hitsPerPage=5",
            urlencoding(query)
        );
        let body: HnSearchResponse = self.fetch_json(&url).await?;

        if body.nb_hits == 0 {
            return None;
        }

        let mut data_points = vec![format!("hn_stories_mentioning_topic: {}", body.nb_hits)];
        for hit in body.hits.iter().take(3) {
            if let Some(title) = &hit.title {
                let pts = hit.points.unwrap_or(0);
                data_points.push(format!("hn_story: \"{}\" ({} pts)", title, pts));
            }
        }

        Some(DataSource {
            name: "HackerNews Algolia Search".to_string(),
            url,
            retrieval_date: Utc::now(),
            data_points,
            is_validated: true,
        })
    }

    /// Wikipedia opensearch — conceptos relacionados y extracto de contexto.
    async fn wikipedia(&self, query: &str) -> Option<DataSource> {
        let lang = if query.chars().any(|c| "áéíóúñü¿¡".contains(c)) {
            "es"
        } else {
            "en"
        };
        let url = format!(
            "https://{}.wikipedia.org/w/api.php?action=query&list=search&srsearch={}&format=json&srlimit=5",
            lang,
            urlencoding(query)
        );
        let body: WikiSearchResponse = self.fetch_json(&url).await?;

        let hits = &body.query.search;
        if hits.is_empty() {
            return None;
        }

        let mut data_points = vec![format!("wikipedia_results: {}", hits.len())];
        for hit in hits.iter().take(5) {
            let snippet: String = hit.snippet.chars().take(200).collect();
            data_points.push(format!("wiki_result: \"{}\" — {}", hit.title, snippet));
        }

        let first_title = hits[0].title.replace(' ', "_");
        Some(DataSource {
            name: format!("Wikipedia ({})", lang),
            url: format!("https://{}.wikipedia.org/wiki/{}", lang, first_title),
            retrieval_date: Utc::now(),
            data_points,
            is_validated: true,
        })
    }

    /// arXiv — papers académicos sobre el tema (fuerte para nichos tech).
    async fn arxiv(&self, query: &str) -> Option<DataSource> {
        let url = format!(
            "http://export.arxiv.org/api/query?search_query=all:{}&start=0&max_results=5",
            urlencoding(query)
        );
        let text = match self.http.get(&url).send().await {
            Ok(resp) if resp.status().is_success() => match resp.text().await {
                Ok(t) => t,
                Err(e) => {
                    tracing::warn!("[WebResearch] arXiv body read failed: {}", e);
                    return None;
                }
            },
            Ok(resp) => {
                tracing::warn!("[WebResearch] arXiv HTTP {}", resp.status());
                return None;
            }
            Err(e) => {
                tracing::warn!("[WebResearch] arXiv request failed: {}", e);
                return None;
            }
        };
        // arXiv devuelve Atom XML — parseo mínimo sin dependencia XML
        let feed: ArxivFeed = quick_xml_parse(&text)?;

        if feed.entries.is_empty() {
            return None;
        }

        let mut data_points = vec![format!("arxiv_papers_found: {}", feed.entries.len())];
        for entry in feed.entries.iter().take(3) {
            let title = entry.title.clone().unwrap_or_default();
            let title = title.split_whitespace().collect::<Vec<_>>().join(" ");
            if !title.is_empty() {
                data_points.push(format!("arxiv_paper: \"{}\"", title));
            }
        }

        Some(DataSource {
            name: "arXiv API".to_string(),
            url,
            retrieval_date: Utc::now(),
            data_points,
            is_validated: true,
        })
    }

    /// DuckDuckGo Instant Answer — abstract de conocimiento general.
    async fn duckduckgo(&self, query: &str) -> Option<DataSource> {
        let url = format!(
            "https://api.duckduckgo.com/?q={}&format=json&no_html=1&skip_disambig=1",
            urlencoding(query)
        );
        let body: DdgResponse = self.fetch_json(&url).await?;

        if body.abstract_text.is_empty() {
            return None;
        }

        let snippet: String = body.abstract_text.chars().take(400).collect();
        Some(DataSource {
            name: "DuckDuckGo Instant Answer".to_string(),
            url: if body.abstract_url.is_empty() {
                url
            } else {
                body.abstract_url
            },
            retrieval_date: Utc::now(),
            data_points: vec![format!("ddg_abstract: \"{}\"", snippet)],
            is_validated: true,
        })
    }

    /// Semantic Scholar — papers con abstract (gratis, sin API key).
    /// Cobertura ML/AI mucho mejor que arXiv para temas de fine-tuning.
    async fn semanticscholar(&self, query: &str) -> Option<DataSource> {
        let url = format!(
            "https://api.semanticscholar.org/graph/v1/paper/search?query={}&limit=5&fields=title,abstract,year,url",
            urlencoding(query)
        );
        let body: SsResponse = self.fetch_json(&url).await?;

        if body.data.is_empty() {
            return None;
        }

        let mut data_points = vec![format!("semantic_scholar_papers: {}", body.total)];
        for paper in body.data.iter().take(3) {
            let title = paper.title.clone().unwrap_or_default();
            if title.is_empty() {
                continue;
            }
            let year = paper.year.map(|y| format!(" ({})", y)).unwrap_or_default();
            let abstract_snippet: String = paper
                .abstract_text
                .as_deref()
                .unwrap_or("")
                .chars()
                .take(200)
                .collect();
            data_points.push(format!(
                "ss_paper: \"{}\"{} — {}",
                title, year, abstract_snippet
            ));
        }

        Some(DataSource {
            name: "Semantic Scholar".to_string(),
            url,
            retrieval_date: Utc::now(),
            data_points,
            is_validated: true,
        })
    }

    /// OpenAlex — índice abierto de ~250M trabajos académicos (gratis, sin key).
    /// Complementa arXiv/S2 con cobertura multidisciplinaria y metadatos ricos.
    async fn openalex(&self, query: &str) -> Option<DataSource> {
        let url = format!(
            "https://api.openalex.org/works?search={}&per-page=5&select=display_name,publication_year,doi",
            urlencoding(query)
        );
        let body: OpenAlexResponse = self.fetch_json(&url).await?;

        if body.results.is_empty() {
            return None;
        }

        let mut data_points = vec![format!("openalex_works: {}", body.meta.count)];
        for work in body.results.iter().take(5) {
            if let Some(name) = &work.display_name {
                let year = work
                    .publication_year
                    .map(|y| format!(" ({})", y))
                    .unwrap_or_default();
                data_points.push(format!("openalex_work: \"{}\"{}", name, year));
            }
        }

        Some(DataSource {
            name: "OpenAlex".to_string(),
            url,
            retrieval_date: Utc::now(),
            data_points,
            is_validated: true,
        })
    }

    /// GitHub READMEs — corpus real: para los top repos del query, baja el
    /// README (la fuente de verdad de cada proyecto) y devuelve extractos.
    /// Esto convierte a GitHub en fuente de conocimiento, no solo de metadata.
    /// Rate limit: sin token ~60 req/h core; con `GITHUB_TOKEN` env sube a
    /// 5000/h. Solo se fetchean los 2 mejores repos para no quemar cuota.
    async fn github_readmes(&self, query: &str) -> Option<DataSource> {
        let search_url = format!(
            "https://api.github.com/search/repositories?q={}&sort=stars&order=desc&per_page=3",
            urlencoding(query)
        );
        let mut req = self
            .http
            .get(&search_url)
            .header("Accept", "application/vnd.github+json");
        if let Ok(token) = std::env::var("GITHUB_TOKEN") {
            if !token.is_empty() {
                req = req.header("Authorization", format!("Bearer {}", token));
            }
        }
        let body: GhSearchResponse = req.send().await.ok()?.json().await.ok()?;

        if body.items.is_empty() {
            return None;
        }

        let mut data_points = vec![format!(
            "github_top_repos: {}",
            body.items.len()
        )];
        let mut fetched = 0;
        for item in body.items.iter().take(2) {
            let readme_url = format!(
                "https://api.github.com/repos/{}/readme",
                item.full_name
            );
            let mut rreq = self
                .http
                .get(&readme_url)
                .header("Accept", "application/vnd.github.raw+json");
            if let Ok(token) = std::env::var("GITHUB_TOKEN") {
                if !token.is_empty() {
                    rreq = rreq.header("Authorization", format!("Bearer {}", token));
                }
            }
            let text = match rreq.send().await {
                Ok(resp) if resp.status().is_success() => match resp.text().await {
                    Ok(t) => t,
                    Err(_) => continue,
                },
                _ => continue,
            };
            // Extracto: primeras líneas con contenido (salta badges/headers HTML)
            let excerpt: String = text
                .lines()
                .map(str::trim)
                .filter(|l| !l.is_empty() && !l.starts_with('<') && !l.starts_with('!'))
                .take(12)
                .collect::<Vec<_>>()
                .join(" ");
            let excerpt: String = excerpt.chars().take(600).collect();
            if excerpt.is_empty() {
                continue;
            }
            fetched += 1;
            data_points.push(format!(
                "github_readme: \"{}\" (★{}) — {}",
                item.full_name, item.stargazers_count, excerpt
            ));
        }

        if fetched == 0 {
            return None;
        }

        Some(DataSource {
            name: "GitHub READMEs".to_string(),
            url: search_url,
            retrieval_date: Utc::now(),
            data_points,
            is_validated: true,
        })
    }
}

impl Default for WebResearchClient {
    fn default() -> Self {
        Self::new()
    }
}

/// Normaliza una query libre a keywords significativas para las APIs de
/// research: remueve stopwords (es+en), se queda con palabras >2 chars y
/// limita a 8 keywords. Si no queda nada útil, devuelve la query original.
fn keyword_query(query: &str) -> String {
    const STOPWORDS: &[&str] = &[
        // Spanish
        "que", "para", "con", "por", "una", "los", "las", "del", "como", "más", "pero", "sus", "le",
        "ya", "o", "fue", "son", "al", "lo", "esta", "hay", "sobre", "entre", "cuando", "muy",
        "sin", "sobre", "esto", "eso", "esa", "ese", "han", "ser", "tiene", "tienen", "puede",
        "pueden", "hacer", // English
        "the", "and", "for", "are", "but", "not", "you", "all", "can", "had", "her", "was", "one",
        "our", "out", "has", "have", "been", "were", "they", "which", "their", "what", "about",
        "would", "there", "could", "other", "than", "then", "when", "who", "how", "why", "does",
        "did", "from",
    ];

    let keywords: Vec<String> = query
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.len() > 2 && !STOPWORDS.contains(w))
        .take(8)
        .map(String::from)
        .collect();

    if keywords.is_empty() {
        query.to_string()
    } else {
        keywords.join(" ")
    }
}

/// Wrapper pub(crate) para que otros módulos (factcheck) reutilicen la
/// normalización de queries sin duplicar la heurística.
pub(crate) fn keyword_query_pub(query: &str) -> String {
    keyword_query(query)
}

/// Wrapper pub(crate) del url-encoding mínimo.
pub(crate) fn urlencoding_pub(s: &str) -> String {
    urlencoding(s)
}

/// URL-encoding mínimo para query params (solo espacios y caracteres no seguros).
fn urlencoding(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

/// Parseo mínimo del feed Atom de arXiv sin dependencia XML completa.
/// Extrae <entry>...</entry> y dentro <title> y <summary>.
fn quick_xml_parse(xml: &str) -> Option<ArxivFeed> {
    let mut entries = Vec::new();
    for block in xml.split("<entry>").skip(1) {
        let block = block.split("</entry>").next().unwrap_or(block);
        let title = extract_tag(block, "title");
        let summary = extract_tag(block, "summary");
        entries.push(ArxivEntry { title, summary });
        if entries.len() >= 5 {
            break;
        }
    }
    if entries.is_empty() {
        None
    } else {
        Some(ArxivFeed { entries })
    }
}

fn extract_tag(block: &str, tag: &str) -> Option<String> {
    let open = format!("<{}>", tag);
    let close = format!("</{}>", tag);
    let start = block.find(&open)? + open.len();
    let end = block[start..].find(&close)? + start;
    let text = block[start..end].trim();
    if text.is_empty() {
        None
    } else {
        Some(text.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_urlencoding() {
        assert_eq!(urlencoding("hello world"), "hello%20world");
        assert_eq!(urlencoding("ai+ml"), "ai%2Bml");
    }

    #[test]
    fn test_quick_xml_parse() {
        let xml = r#"<?xml version="1.0"?><feed><entry><title>Test Paper</title><summary>Abstract here.</summary></entry><entry><title>Another</title><summary>More.</summary></entry></feed>"#;
        let feed = quick_xml_parse(xml).unwrap();
        assert_eq!(feed.entries.len(), 2);
        assert_eq!(feed.entries[0].title.as_deref(), Some("Test Paper"));
    }
}
