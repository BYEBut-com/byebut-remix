//! Web Research Service - Investigación web multi-fuente para el Prediction Engine
//!
//! Servicio de investigación que consulta APIs JSON públicas y gratuitas en
//! paralelo, clasificadas por categoría y tier de confianza:
//!
//! - **academic**: arXiv, Semantic Scholar, OpenAlex, Europe PMC, Crossref,
//!   Unpaywall (resolución de PDFs open-access por DOI)
//! - **news**: GDELT DOC 2.0 (noticias globales en tiempo real), Google News RSS
//! - **dev**: GitHub Search + READMEs, crates.io, npm, Hugging Face, StackExchange
//! - **data**: Wikidata (hechos estructurados verificables)
//! - **community**: HackerNews, Reddit, Wikipedia, StackExchange
//! - **web**: DuckDuckGo Instant Answer, Brave Search (opcional, `BRAVE_SEARCH_API_KEY`)
//!
//! Arquitectura:
//! - `ProviderId` + catálogo declarativo (`provider_catalog`) — cada fuente
//!   declara categoría, tier y si requiere auth.
//! - Query planner (`plan_providers`): clasifica el query por dominio y
//!   selecciona las fuentes relevantes; `sources:"all"` o depth `deep`
//!   disparan el catálogo completo.
//! - Resiliencia: timeout por request, circuit breaker por proveedor
//!   (3 fallos → cooldown 5min) y caché TTL 10min por (query, plan, depth).
//! - Corroboración: extrae DOIs/URLs compartidas entre fuentes y reporta
//!   cobertura por categoría — datos verificables, no solo volumen.
//! - Mejor esfuerzo por fuente: si una API falla se salta y se siguen las
//!   demás. Nunca inventa datos: solo reporta lo que la fuente devolvió.
//!
//! `research()` conserva la firma histórica (`Vec<DataSource>`) para los
//! consumidores existentes (factcheck, strategic, market_research, etc.).
//! `research_detailed()` expone la matriz de salud por proveedor, el plan
//! usado, la corroboración y el flag de cache-hit para el endpoint HTTP.

use chrono::Utc;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use super::validation::DataSource;

const TIMEOUT_SECS: u64 = 12;
const PER_PAGE_FAST: usize = 5;
const PER_PAGE_DEEP: usize = 10;
const CACHE_TTL: Duration = Duration::from_secs(600);
const CACHE_MAX_ENTRIES: usize = 256;
const BREAKER_THRESHOLD: u32 = 3;
const BREAKER_COOLDOWN: Duration = Duration::from_secs(300);
const UNPAYWALL_MAX_DOIS: usize = 3;

/// Cap de requests HTTP concurrentes del research — antes el JoinSet
/// de research_detailed disparaba TODOS los providers del plan a la vez
/// (~19 simultáneos por query), martillando APIs públicas gratuitas.
fn provider_semaphore() -> &'static tokio::sync::Semaphore {
    static SEM: OnceLock<tokio::sync::Semaphore> = OnceLock::new();
    SEM.get_or_init(|| tokio::sync::Semaphore::new(6))
}

// Correlation id por query de research — task_local propagado por
// tokio::spawn a las tasks del JoinSet; los helpers HTTP lo inyectan
// como header `x-correlation-id` para trazabilidad provider↔query.
tokio::task_local! {
    static RESEARCH_CORRELATION_ID: String;
}

/// `Retry-After` (delta-seconds) del header → secs, cap 60.
fn retry_after_secs(headers: &reqwest::header::HeaderMap) -> Option<u64> {
    headers
        .get(reqwest::header::RETRY_AFTER)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.trim().parse::<u64>().ok())
        .map(|s| s.min(60))
}

/// Error HTTP enriquecido: status + `retry_after=Ns` cuando el provider
/// lo declara — antes los 403/429 llegaban como "HTTP 429" a secas y
/// nadie parseaba la directiva del upstream.
async fn http_error_with_retry_after(resp: &reqwest::Response) -> String {
    let status = resp.status();
    match retry_after_secs(resp.headers()) {
        Some(secs) => format!("HTTP {} retry_after={}s", status, secs),
        None => format!("HTTP {}", status),
    }
}

// ============================================================================
// Catálogo de proveedores
// ============================================================================

/// Identificador estable de cada fuente de investigación.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProviderId {
    Hackernews,
    Wikipedia,
    Arxiv,
    Duckduckgo,
    GithubRepos,
    GithubReadmes,
    Reddit,
    Stackexchange,
    Semanticscholar,
    Openalex,
    Europepmc,
    Crossref,
    Gdelt,
    GoogleNews,
    Wikidata,
    CratesIo,
    Npm,
    Huggingface,
    Brave,
    /// No es un provider de query — corre como post-pass sobre los DOIs
    /// encontrados (resuelve PDFs open-access).
    Unpaywall,
}

impl ProviderId {
    /// Todos los providers que responden a una query libre (Unpaywall queda
    /// afuera: se dispara como enriquecimiento post-research).
    pub const QUERY_PROVIDERS: &'static [ProviderId] = &[
        ProviderId::Hackernews,
        ProviderId::Wikipedia,
        ProviderId::Arxiv,
        ProviderId::Duckduckgo,
        ProviderId::GithubRepos,
        ProviderId::GithubReadmes,
        ProviderId::Reddit,
        ProviderId::Stackexchange,
        ProviderId::Semanticscholar,
        ProviderId::Openalex,
        ProviderId::Europepmc,
        ProviderId::Crossref,
        ProviderId::Gdelt,
        ProviderId::GoogleNews,
        ProviderId::Wikidata,
        ProviderId::CratesIo,
        ProviderId::Npm,
        ProviderId::Huggingface,
        ProviderId::Brave,
    ];

    /// Set "legacy": las 10 fuentes originales — comportamiento histórico
    /// cuando el query no matchea ninguna categoría conocida.
    const LEGACY_PLAN: &'static [ProviderId] = &[
        ProviderId::Hackernews,
        ProviderId::Wikipedia,
        ProviderId::Arxiv,
        ProviderId::Duckduckgo,
        ProviderId::GithubRepos,
        ProviderId::GithubReadmes,
        ProviderId::Reddit,
        ProviderId::Stackexchange,
        ProviderId::Semanticscholar,
        ProviderId::Openalex,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Hackernews => "hackernews",
            Self::Wikipedia => "wikipedia",
            Self::Arxiv => "arxiv",
            Self::Duckduckgo => "duckduckgo",
            Self::GithubRepos => "github_repos",
            Self::GithubReadmes => "github_readmes",
            Self::Reddit => "reddit",
            Self::Stackexchange => "stackexchange",
            Self::Semanticscholar => "semanticscholar",
            Self::Openalex => "openalex",
            Self::Europepmc => "europepmc",
            Self::Crossref => "crossref",
            Self::Gdelt => "gdelt",
            Self::GoogleNews => "google_news",
            Self::Wikidata => "wikidata",
            Self::CratesIo => "crates_io",
            Self::Npm => "npm",
            Self::Huggingface => "huggingface",
            Self::Brave => "brave",
            Self::Unpaywall => "unpaywall",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        Self::QUERY_PROVIDERS
            .iter()
            .copied()
            .chain(std::iter::once(Self::Unpaywall))
            .find(|p| p.as_str() == s.trim().to_lowercase().as_str())
    }

    pub fn display_name(self) -> &'static str {
        match self {
            Self::Hackernews => "HackerNews Algolia Search",
            Self::Wikipedia => "Wikipedia",
            Self::Arxiv => "arXiv API",
            Self::Duckduckgo => "DuckDuckGo Instant Answer",
            Self::GithubRepos => "GitHub Search API",
            Self::GithubReadmes => "GitHub READMEs",
            Self::Reddit => "Reddit Search",
            Self::Stackexchange => "Stack Exchange API",
            Self::Semanticscholar => "Semantic Scholar",
            Self::Openalex => "OpenAlex",
            Self::Europepmc => "Europe PMC",
            Self::Crossref => "Crossref",
            Self::Gdelt => "GDELT DOC 2.0",
            Self::GoogleNews => "Google News RSS",
            Self::Wikidata => "Wikidata",
            Self::CratesIo => "crates.io",
            Self::Npm => "npm Registry",
            Self::Huggingface => "Hugging Face Hub",
            Self::Brave => "Brave Search",
            Self::Unpaywall => "Unpaywall",
        }
    }

    /// Categoría temática del proveedor.
    pub fn category(self) -> &'static str {
        match self {
            Self::Arxiv
            | Self::Semanticscholar
            | Self::Openalex
            | Self::Europepmc
            | Self::Crossref
            | Self::Unpaywall => "academic",
            Self::Gdelt | Self::GoogleNews => "news",
            Self::GithubRepos
            | Self::GithubReadmes
            | Self::CratesIo
            | Self::Npm
            | Self::Huggingface
            | Self::Stackexchange => "dev",
            Self::Wikidata => "data",
            Self::Hackernews | Self::Reddit => "community",
            Self::Wikipedia | Self::Duckduckgo | Self::Brave => "web",
        }
    }

    /// Tier de confianza de la fuente.
    /// - `primary`: API del origen primario (papers, paquetes, hechos).
    /// - `aggregator`: índice que agrega múltiples orígenes.
    /// - `community`: señal de comunidad / referencia editada.
    pub fn tier(self) -> &'static str {
        match self {
            Self::Arxiv
            | Self::Europepmc
            | Self::Crossref
            | Self::Wikidata
            | Self::GithubRepos
            | Self::GithubReadmes
            | Self::CratesIo
            | Self::Npm
            | Self::Huggingface
            | Self::Unpaywall => "primary",
            Self::Openalex
            | Self::Semanticscholar
            | Self::Gdelt
            | Self::GoogleNews
            | Self::Duckduckgo
            | Self::Brave
            | Self::Hackernews => "aggregator",
            Self::Wikipedia | Self::Reddit | Self::Stackexchange => "community",
        }
    }

    /// Si la fuente necesita credencial propia para rendir bien.
    pub fn auth_required(self) -> bool {
        matches!(self, Self::Brave)
    }
}

/// Ficha pública de un proveedor para `GET /research/sources`.
#[derive(Debug, Clone, Serialize)]
pub struct ProviderInfo {
    pub id: &'static str,
    pub name: &'static str,
    pub category: &'static str,
    pub tier: &'static str,
    pub auth_required: bool,
    pub configured: bool,
}

/// Catálogo completo de proveedores (incluye `unpaywall`, que corre como
/// post-pass de enriquecimiento y no responde a queries libres).
pub fn provider_catalog() -> Vec<ProviderInfo> {
    let all = ProviderId::QUERY_PROVIDERS
        .iter()
        .copied()
        .chain(std::iter::once(ProviderId::Unpaywall));
    all.map(|p| ProviderInfo {
        id: p.as_str(),
        name: p.display_name(),
        category: p.category(),
        tier: p.tier(),
        auth_required: p.auth_required(),
        configured: !p.auth_required() || brave_key().is_some(),
    })
    .collect()
}

// ============================================================================
// Query planner
// ============================================================================

const ACADEMIC_KW: &[&str] = &[
    "paper",
    "study",
    "studies",
    "research",
    "arxiv",
    "doi",
    "clinical",
    "trial",
    "meta-analysis",
    "preprint",
    "journal",
    "citation",
    "cite",
    "estudio",
    "estudios",
    "investigacion",
    "investigación",
    "enfermedad",
    "enfermedades",
    "tratamiento",
    "vacuna",
    "cancer",
    "cáncer",
    "salud",
    "medicina",
    "medico",
    "médico",
    "dosis",
    "machine learning",
    "deep learning",
    "llm",
    "fine-tun",
    "fine tun",
    "modelo",
    "model",
    "algorithm",
    "algoritmo",
    "neural",
    "red neuronal",
    "dataset",
];

const NEWS_KW: &[&str] = &[
    "news",
    "noticia",
    "noticias",
    "hoy",
    "ayer",
    "latest",
    "breaking",
    "announce",
    "anuncia",
    "anuncio",
    "launch",
    "lanzamiento",
    "release",
    "estreno",
    "gana",
    "ganó",
    "elecciones",
    "presidente electo",
    "today",
    "tonight",
    "just in",
];

const DEV_KW: &[&str] = &[
    "rust",
    "crate",
    "npm",
    "python",
    "javascript",
    "typescript",
    "java ",
    "golang",
    "sdk",
    "library",
    "libreria",
    "librería",
    "framework",
    "github",
    "code",
    "codigo",
    "código",
    "error",
    "bug",
    "debug",
    "documentation",
    "docs",
    "doc",
    "react",
    "node",
    "django",
    "spring",
    "compiler",
    "runtime",
    "deploy",
    "ci/cd",
    "program",
    "programa",
    "software",
    "libreria",
    "paquete",
    "package",
    "module",
    "modulo",
    "módulo",
    "function",
    "funcion",
    "función",
    "class",
    "clase",
];

const DATA_KW: &[&str] = &[
    "capital",
    "poblacion",
    "población",
    "population",
    "gdp",
    "pib",
    "statistic",
    "estadistica",
    "estadística",
    "censo",
    "presidente",
    "president",
    "ceo",
    "founder",
    "fundador",
    "fundadora",
    "empresa",
    "company",
    "currency",
    "divisa",
    "moneda",
    "precio",
    "price",
    "inflacion",
    "inflación",
    "desempleo",
    "unemployment",
    "birth",
    "nacimiento",
    "mayor",
    "oldest",
    "largest",
    "biggest",
    "record",
    "récord",
];

const COMMUNITY_KW: &[&str] = &[
    "reddit",
    "opinion",
    "opinión",
    "foro",
    "forum",
    "community",
    "comunidad",
    "review",
    "experiencia",
    "experience",
    "debate",
    "discuss",
    "discusion",
    "discusión",
    "what do people",
    "que dice la gente",
];

/// Detecta las categorías temáticas presentes en el query (substring match
/// sobre keywords es/en). Devuelve set de categorías.
pub fn detect_categories(query: &str) -> HashSet<&'static str> {
    let q = query.to_lowercase();
    let mut cats = HashSet::new();
    let mut check = |kws: &[&str], cat: &'static str| {
        if kws.iter().any(|kw| q.contains(kw)) {
            cats.insert(cat);
        }
    };
    check(ACADEMIC_KW, "academic");
    check(NEWS_KW, "news");
    check(DEV_KW, "dev");
    check(DATA_KW, "data");
    check(COMMUNITY_KW, "community");
    cats
}

/// Decide qué proveedores consultar.
///
/// - `filter` explícito: lista de ids (`"hackernews,general"` style strings)
///   o `"all"` → catálogo completo de query providers.
/// - `deep=true` → todos los query providers + post-pass Unpaywall.
/// - Sin filtro ni categorías detectadas → plan legacy (las 10 fuentes
///   originales) para no romper el comportamiento histórico.
/// - Con categorías → providers de esas categorías + siempre las fuentes
///   `web` de conocimiento general (Wikipedia, DuckDuckGo, Brave si hay key).
pub fn plan_providers(query: &str, filter: Option<&[String]>, deep: bool) -> Vec<ProviderId> {
    if let Some(f) = filter {
        let mut seen = HashSet::new();
        let mut out = Vec::new();
        for item in f {
            let item = item.trim().to_lowercase();
            if item == "all" {
                return ProviderId::QUERY_PROVIDERS.to_vec();
            }
            if item == "auto" || item.is_empty() {
                continue;
            }
            for part in item.split(',') {
                if let Some(id) = ProviderId::from_str(part) {
                    if id != ProviderId::Unpaywall && seen.insert(id) {
                        out.push(id);
                    }
                }
            }
        }
        if !out.is_empty() {
            return out;
        }
        // Filter presente pero sin ids válidos → caer a auto.
    }

    if deep {
        return ProviderId::QUERY_PROVIDERS.to_vec();
    }

    let cats = detect_categories(query);
    if cats.is_empty() {
        return ProviderId::LEGACY_PLAN.to_vec();
    }

    let mut out = Vec::new();
    for p in ProviderId::QUERY_PROVIDERS {
        let cat = p.category();
        if cats.contains(cat) || cat == "web" {
            out.push(*p);
        }
    }
    // Mínimo razonable: si la intersección quedó muy chica, completar con
    // el set legacy para no devolver una respuesta empobrecida.
    if out.len() < 4 {
        for p in ProviderId::LEGACY_PLAN {
            if !out.contains(p) {
                out.push(*p);
            }
        }
    }
    out
}

// ============================================================================
// Resultado estructurado
// ============================================================================

/// Estado de salud de un proveedor en una ejecución concreta.
#[derive(Debug, Clone, Serialize)]
pub struct ProviderHealth {
    pub provider: &'static str,
    pub name: &'static str,
    pub category: &'static str,
    pub tier: &'static str,
    /// "ok" | "empty" | "failed" | "skipped" | "skipped_breaker" | "skipped_no_key"
    pub status: &'static str,
    pub latency_ms: u64,
    /// Cantidad de data_points que aportó la fuente (0 si no devolvió).
    pub results: usize,
}

/// Identificador compartido entre fuentes (DOI o URL) — base del
/// corroboration score: si 3 fuentes independientes apuntan al mismo
/// DOI/URL, la evidencia es más fuerte que una fuente sola.
#[derive(Debug, Clone, Serialize)]
pub struct SharedIdentifier {
    /// "doi" | "url"
    pub kind: String,
    pub value: String,
    pub providers: Vec<String>,
    pub mentions: usize,
}

/// Señales de corroboración cruzada entre fuentes.
#[derive(Debug, Clone, Serialize)]
pub struct Corroboration {
    /// DOIs/URLs que aparecen en más de una fuente, ordenados por menciones.
    pub shared_identifiers: Vec<SharedIdentifier>,
    /// Cantidad de proveedores OK por categoría.
    pub category_coverage: BTreeMap<String, u64>,
    /// Fuentes que devolvieron datos vs fuentes consultadas.
    pub sources_with_data: usize,
    pub providers_consulted: usize,
}

/// Resultado completo de una investigación (fuentes + telemetría).
#[derive(Debug, Clone, Serialize)]
pub struct ResearchResult {
    pub sources: Vec<DataSource>,
    /// Provider id paralelo a `sources` (mismo orden) — provenance exacta.
    pub source_providers: Vec<String>,
    pub provider_matrix: Vec<ProviderHealth>,
    pub corroboration: Corroboration,
    /// Providers que el planner seleccionó para esta query.
    pub plan: Vec<String>,
    pub cache_hit: bool,
}

// ============================================================================
// Estado global: caché, circuit breaker, métricas
// ============================================================================

struct CacheEntry {
    at: Instant,
    result: ResearchResult,
}

fn cache() -> &'static Mutex<HashMap<String, CacheEntry>> {
    static C: OnceLock<Mutex<HashMap<String, CacheEntry>>> = OnceLock::new();
    C.get_or_init(|| Mutex::new(HashMap::new()))
}

struct BreakerEntry {
    failures: u32,
    open_until: Instant,
}

fn breakers() -> &'static Mutex<HashMap<ProviderId, BreakerEntry>> {
    static B: OnceLock<Mutex<HashMap<ProviderId, BreakerEntry>>> = OnceLock::new();
    B.get_or_init(|| Mutex::new(HashMap::new()))
}

fn breaker_open(id: ProviderId) -> bool {
    breakers()
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .get(&id)
        .map(|b| b.open_until > Instant::now())
        .unwrap_or(false)
}

fn record_provider_result(id: ProviderId, ok: bool) {
    let mut map = breakers().lock().unwrap_or_else(|e| e.into_inner());
    let entry = map.entry(id).or_insert(BreakerEntry {
        failures: 0,
        open_until: Instant::now(),
    });
    if ok {
        entry.failures = 0;
        entry.open_until = Instant::now();
    } else {
        entry.failures += 1;
        if entry.failures >= BREAKER_THRESHOLD {
            entry.open_until = Instant::now() + BREAKER_COOLDOWN;
            tracing::warn!(
                "[WebResearch] circuit breaker OPEN for {} ({} consecutive failures, cooldown {}s)",
                id.as_str(),
                entry.failures,
                BREAKER_COOLDOWN.as_secs()
            );
        }
    }
}

#[derive(Default)]
struct ResearchStats {
    queries: AtomicU64,
    cache_hits: AtomicU64,
    sources_returned: AtomicU64,
    provider_calls: AtomicU64,
    provider_failures: AtomicU64,
}

fn stats() -> &'static ResearchStats {
    static S: OnceLock<ResearchStats> = OnceLock::new();
    S.get_or_init(ResearchStats::default)
}

/// Métricas agregadas del servicio (para /research/sources o /metrics).
pub fn research_stats() -> serde_json::Value {
    serde_json::json!({
        "queries_total": stats().queries.load(Ordering::Relaxed),
        "cache_hits": stats().cache_hits.load(Ordering::Relaxed),
        "sources_returned": stats().sources_returned.load(Ordering::Relaxed),
        "provider_calls": stats().provider_calls.load(Ordering::Relaxed),
        "provider_failures": stats().provider_failures.load(Ordering::Relaxed),
        "providers": ProviderId::QUERY_PROVIDERS.len(),
        "cache_ttl_secs": CACHE_TTL.as_secs(),
        "breaker_threshold": BREAKER_THRESHOLD,
        "breaker_cooldown_secs": BREAKER_COOLDOWN.as_secs(),
    })
}

// ============================================================================
// Cliente
// ============================================================================

/// Cliente de investigación web (async, reqwest).
#[derive(Clone)]
pub struct WebResearchClient {
    http: reqwest::Client,
}

/// Resultado interno de un provider: distingue "sin datos" de "falló" para
/// la matriz de salud y el circuit breaker.
enum ProviderOutcome {
    Ok(DataSource),
    /// La fuente respondió bien pero no tenía resultados para la query.
    Empty,
    /// La fuente falló (HTTP/JSON/timeout) — cuenta para el breaker.
    Failed,
    /// No se ejecutó por falta de credencial (p.ej. Brave sin key).
    SkippedNoKey,
}

impl ProviderOutcome {
    fn is_failure(&self) -> bool {
        matches!(self, Self::Failed)
    }
}

// ---- Response structs (solo las necesarias; serde default = tolerante) ----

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
    #[serde(default, rename = "published")]
    published: Option<String>,
    #[serde(default, rename = "id")]
    id: Option<String>,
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
    #[serde(default)]
    is_answered: bool,
    #[serde(default)]
    link: Option<String>,
}

#[derive(Debug, Deserialize)]
struct DdgResponse {
    #[serde(default)]
    abstract_text: String,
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
    external_ids: Option<SsExternalIds>,
}

#[derive(Debug, Deserialize)]
struct SsExternalIds {
    #[serde(default)]
    doi: Option<String>,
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

#[derive(Debug, Deserialize)]
struct EuropePmcResponse {
    #[serde(default, rename = "hitCount")]
    hit_count: u64,
    #[serde(default, rename = "resultList")]
    result_list: EuropePmcResultList,
}

#[derive(Debug, Default, Deserialize)]
struct EuropePmcResultList {
    #[serde(default)]
    result: Vec<EuropePmcResult>,
}

#[derive(Debug, Deserialize)]
struct EuropePmcResult {
    #[serde(default)]
    title: Option<String>,
    #[serde(default, rename = "pubYear")]
    pub_year: Option<String>,
    #[serde(default)]
    doi: Option<String>,
    #[serde(default, rename = "isOpenAccess")]
    is_open_access: Option<String>,
}

#[derive(Debug, Deserialize)]
struct CrossrefResponse {
    #[serde(default)]
    message: CrossrefMessage,
}

#[derive(Debug, Default, Deserialize)]
struct CrossrefMessage {
    #[serde(default)]
    items: Vec<CrossrefWork>,
}

#[derive(Debug, Deserialize)]
struct CrossrefWork {
    #[serde(default, rename = "DOI")]
    doi: Option<String>,
    #[serde(default)]
    title: Vec<String>,
    #[serde(default)]
    publisher: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GdeltResponse {
    #[serde(default)]
    articles: Vec<GdeltArticle>,
}

#[derive(Debug, Deserialize)]
struct GdeltArticle {
    #[serde(default)]
    title: String,
    #[serde(default)]
    domain: String,
    #[serde(default, rename = "seendate")]
    seendate: String,
}

#[derive(Debug, Deserialize)]
struct WikiEntitiesResponse {
    #[serde(default)]
    search: Vec<WikiEntity>,
}

#[derive(Debug, Deserialize)]
struct WikiEntity {
    #[serde(default)]
    id: String,
    #[serde(default)]
    label: String,
    #[serde(default)]
    description: String,
}

#[derive(Debug, Deserialize)]
struct CratesResponse {
    #[serde(default)]
    crates: Vec<CrateInfo>,
}

#[derive(Debug, Deserialize)]
struct CrateInfo {
    #[serde(default)]
    id: String,
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    downloads: u64,
    #[serde(default, rename = "recent_downloads")]
    recent_downloads: u64,
    #[serde(default, rename = "max_version")]
    max_version: Option<String>,
}

#[derive(Debug, Deserialize)]
struct NpmSearchResponse {
    #[serde(default)]
    objects: Vec<NpmObject>,
    #[serde(default)]
    total: u64,
}

#[derive(Debug, Deserialize)]
struct NpmObject {
    #[serde(default)]
    package: NpmPackage,
}

#[derive(Debug, Default, Deserialize)]
struct NpmPackage {
    #[serde(default)]
    name: String,
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    links: NpmLinks,
}

#[derive(Debug, Default, Deserialize)]
struct NpmLinks {
    #[serde(default)]
    npm: Option<String>,
}

#[derive(Debug, Deserialize)]
struct HfModel {
    #[serde(default)]
    id: String,
    #[serde(default)]
    downloads: u64,
    #[serde(default)]
    likes: u64,
    #[serde(default)]
    tags: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct BraveResponse {
    #[serde(default)]
    web: BraveWeb,
}

#[derive(Debug, Default, Deserialize)]
struct BraveWeb {
    #[serde(default)]
    results: Vec<BraveResult>,
}

#[derive(Debug, Deserialize)]
struct BraveResult {
    #[serde(default)]
    title: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    description: String,
}

#[derive(Debug, Deserialize)]
struct UnpaywallResponse {
    #[serde(default, rename = "is_oa")]
    is_oa: Option<bool>,
    #[serde(default, rename = "best_oa_location")]
    best_oa_location: Option<UnpaywallLocation>,
}

#[derive(Debug, Deserialize)]
struct UnpaywallLocation {
    #[serde(default, rename = "url_for_pdf")]
    url_for_pdf: Option<String>,
    #[serde(default)]
    url: Option<String>,
}

// ============================================================================
// Implementación del cliente
// ============================================================================

fn brave_key() -> Option<String> {
    std::env::var("BRAVE_SEARCH_API_KEY")
        .ok()
        .filter(|k| !k.trim().is_empty())
}

fn unpaywall_email() -> String {
    std::env::var("BYEBUT_RESEARCH_EMAIL")
        .or_else(|_| std::env::var("BYEBUT_UNPAYWALL_EMAIL"))
        .ok()
        .filter(|e| !e.trim().is_empty())
        .unwrap_or_else(|| "research@byebut.com".to_string())
}

fn make_source(name: &str, url: String, data_points: Vec<String>) -> DataSource {
    DataSource {
        name: name.to_string(),
        url,
        retrieval_date: Utc::now(),
        data_points,
        is_validated: true,
    }
}

impl WebResearchClient {
    pub fn new() -> Self {
        let http = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(TIMEOUT_SECS))
            .user_agent("byebut-prediction-sidecar/2.0 (research; contact: research@byebut.com)")
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        Self { http }
    }

    /// Investiga un tema libre y devuelve las fuentes con datos reales.
    /// Firma histórica — plan "auto" + depth "fast". Para telemetría
    /// completa usar `research_detailed`.
    pub async fn research(&self, query: &str) -> Vec<DataSource> {
        self.research_detailed(query, None, false).await.sources
    }

    /// Investigación completa con planner, health matrix, corroboración,
    /// circuit breaker y caché.
    ///
    /// - `filter`: `Some(&["arxiv","gdelt"])` fuerza providers;
    ///   `Some(&["all"])` dispara todo el catálogo.
    /// - `deep`: per_page mayor + post-pass Unpaywall sobre DOIs encontrados.
    pub async fn research_detailed(
        &self,
        query: &str,
        filter: Option<&[String]>,
        deep: bool,
    ) -> ResearchResult {
        let raw = query.trim();
        if raw.is_empty() {
            return empty_result();
        }
        let q = keyword_query(raw);
        let q = q.as_str();

        let plan = plan_providers(q, filter, deep);
        let plan_ids: Vec<String> = plan.iter().map(|p| p.as_str().to_string()).collect();

        // Caché: clave = query normalizada + plan + depth.
        let cache_key = format!("{}|{}|{}", q.to_lowercase(), plan_ids.join(","), deep);
        if let Some(hit) = cache_get(&cache_key) {
            stats().cache_hits.fetch_add(1, Ordering::Relaxed);
            let mut r = hit;
            r.cache_hit = true;
            return r;
        }

        stats().queries.fetch_add(1, Ordering::Relaxed);

        // X-Correlation-ID de la query: todos los providers de este plan
        // lo propagan en sus requests salientes (trazabilidad en logs
        // del provider y debugging de 403/429 por query).
        let correlation_id = uuid::Uuid::new_v4().to_string();
        let research_run = RESEARCH_CORRELATION_ID.scope(
            correlation_id.clone(),
            self.research_inner(q, filter, deep, plan, plan_ids, cache_key),
        );
        return research_run.await;
    }

    async fn research_inner(
        &self,
        q: &str,
        _filter: Option<&[String]>,
        deep: bool,
        plan: Vec<ProviderId>,
        plan_ids: Vec<String>,
        cache_key: String,
    ) -> ResearchResult {
        // Filtrar por circuit breaker.
        let runnable: Vec<(usize, ProviderId)> = plan
            .iter()
            .enumerate()
            .filter(|(_, id)| !breaker_open(**id))
            .map(|(i, id)| (i, *id))
            .collect();

        let per_page = if deep { PER_PAGE_DEEP } else { PER_PAGE_FAST };
        let mut health: Vec<Option<ProviderHealth>> = vec![None; plan.len()];
        // (plan_index, provider, outcome, latency)
        let mut completed: Vec<(usize, ProviderId, ProviderOutcome, u64)> = Vec::new();

        {
            let mut set = tokio::task::JoinSet::new();
            for (idx, id) in runnable {
                let client = self.clone();
                let query_owned = q.to_string();
                set.spawn(async move {
                    let started = Instant::now();
                    let outcome = tokio::time::timeout(
                        Duration::from_secs(TIMEOUT_SECS + 4),
                        client.run_provider(id, &query_owned, per_page),
                    )
                    .await
                    .unwrap_or(ProviderOutcome::Failed);
                    (idx, id, outcome, started.elapsed().as_millis() as u64)
                });
            }
            while let Some(joined) = set.join_next().await {
                match joined {
                    Ok((idx, id, outcome, latency)) => {
                        stats().provider_calls.fetch_add(1, Ordering::Relaxed);
                        if outcome.is_failure() {
                            stats().provider_failures.fetch_add(1, Ordering::Relaxed);
                        }
                        record_provider_result(id, !outcome.is_failure());
                        let (status, results) = match &outcome {
                            ProviderOutcome::Ok(ds) => ("ok", ds.data_points.len()),
                            ProviderOutcome::Empty => ("empty", 0),
                            ProviderOutcome::Failed => ("failed", 0),
                            ProviderOutcome::SkippedNoKey => ("skipped_no_key", 0),
                        };
                        health[idx] = Some(ProviderHealth {
                            provider: id.as_str(),
                            name: id.display_name(),
                            category: id.category(),
                            tier: id.tier(),
                            status,
                            latency_ms: latency,
                            results,
                        });
                        completed.push((idx, id, outcome, latency));
                    }
                    Err(e) => {
                        tracing::warn!("[WebResearch] provider task join error: {}", e);
                    }
                }
            }
        }

        // Providers skipped por breaker (no entraron al JoinSet).
        for (idx, id) in plan.iter().enumerate() {
            if health[idx].is_none() {
                health[idx] = Some(ProviderHealth {
                    provider: id.as_str(),
                    name: id.display_name(),
                    category: id.category(),
                    tier: id.tier(),
                    status: "skipped_breaker",
                    latency_ms: 0,
                    results: 0,
                });
            }
        }

        // Orden determinista por plan.
        completed.sort_by_key(|(idx, _, _, _)| *idx);

        let mut sources = Vec::new();
        let mut source_providers = Vec::new();
        for (_, id, outcome, _) in &completed {
            if let ProviderOutcome::Ok(ds) = outcome {
                sources.push(ds.clone());
                source_providers.push(id.as_str().to_string());
            }
        }

        // Post-pass Unpaywall: resuelve PDFs open-access de los DOIs
        // encontrados en las fuentes académicas (hasta UNPAYWALL_MAX_DOIS).
        if deep || plan.iter().any(|p| p.category() == "academic") {
            let dois = collect_dois(&sources);
            if !dois.is_empty() {
                let oa = self
                    .unpaywall_enrich(&dois[..dois.len().min(UNPAYWALL_MAX_DOIS)])
                    .await;
                if let ProviderOutcome::Ok(ds) = oa {
                    sources.push(ds.clone());
                    source_providers.push(ProviderId::Unpaywall.as_str().to_string());
                    stats().provider_calls.fetch_add(1, Ordering::Relaxed);
                }
            }
        }

        stats()
            .sources_returned
            .fetch_add(sources.len() as u64, Ordering::Relaxed);

        let provider_matrix: Vec<ProviderHealth> = health.into_iter().flatten().collect();
        let corroboration = build_corroboration(&sources, &source_providers, &provider_matrix);

        let result = ResearchResult {
            sources,
            source_providers,
            provider_matrix,
            corroboration,
            plan: plan_ids,
            cache_hit: false,
        };
        cache_put(cache_key, result.clone());
        result
    }

    /// Dispatch de un provider por id.
    async fn run_provider(&self, id: ProviderId, query: &str, per_page: usize) -> ProviderOutcome {
        // Semaphore: aunque el JoinSet spawnea todos los providers del
        // plan, como máximo 6 requests HTTP salen a la vez.
        let _permit = match provider_semaphore().acquire().await {
            Ok(p) => p,
            Err(e) => {
                tracing::warn!("[WebResearch] semaphore closed: {}", e);
                return ProviderOutcome::Failed;
            }
        };
        match id {
            ProviderId::Hackernews => self.hackernews(query, per_page).await,
            ProviderId::Wikipedia => self.wikipedia(query, per_page).await,
            ProviderId::Arxiv => self.arxiv(query, per_page).await,
            ProviderId::Duckduckgo => self.duckduckgo(query).await,
            ProviderId::GithubRepos => self.github_repos(query, per_page).await,
            ProviderId::GithubReadmes => self.github_readmes(query).await,
            ProviderId::Reddit => self.reddit(query, per_page).await,
            ProviderId::Stackexchange => self.stackexchange(query, per_page).await,
            ProviderId::Semanticscholar => self.semanticscholar(query, per_page).await,
            ProviderId::Openalex => self.openalex(query, per_page).await,
            ProviderId::Europepmc => self.europepmc(query, per_page).await,
            ProviderId::Crossref => self.crossref(query, per_page).await,
            ProviderId::Gdelt => self.gdelt(query, per_page).await,
            ProviderId::GoogleNews => self.google_news(query, per_page).await,
            ProviderId::Wikidata => self.wikidata(query, per_page).await,
            ProviderId::CratesIo => self.crates_io(query, per_page).await,
            ProviderId::Npm => self.npm(query, per_page).await,
            ProviderId::Huggingface => self.huggingface(query, per_page).await,
            ProviderId::Brave => self.brave(query, per_page).await,
            ProviderId::Unpaywall => ProviderOutcome::SkippedNoKey, // nunca por query
        }
    }

    // ---- HTTP helpers ----

    /// GET JSON: Err en fallo HTTP/parse (alimenta `Failed` + breaker).
    async fn fetch_json<T: serde::de::DeserializeOwned>(&self, url: &str) -> Result<T, String> {
        let mut req = self.http.get(url);
        if let Ok(cid) = RESEARCH_CORRELATION_ID.try_with(|c| c.clone()) {
            req = req.header("x-correlation-id", cid);
        }
        let resp = req
            .send()
            .await
            .map_err(|e| format!("request failed: {e}"))?;
        if !resp.status().is_success() {
            return Err(http_error_with_retry_after(&resp).await);
        }
        resp.json::<T>()
            .await
            .map_err(|e| format!("JSON parse failed: {e}"))
    }

    /// GET texto plano (RSS/XML): Err en fallo HTTP/lectura.
    async fn fetch_text(&self, url: &str) -> Result<String, String> {
        let mut req = self.http.get(url);
        if let Ok(cid) = RESEARCH_CORRELATION_ID.try_with(|c| c.clone()) {
            req = req.header("x-correlation-id", cid);
        }
        let resp = req
            .send()
            .await
            .map_err(|e| format!("request failed: {e}"))?;
        if !resp.status().is_success() {
            return Err(http_error_with_retry_after(&resp).await);
        }
        resp.text()
            .await
            .map_err(|e| format!("body read failed: {e}"))
    }

    fn http_failed(&self, provider: &str, url: &str, err: &str) -> ProviderOutcome {
        tracing::warn!("[WebResearch] {} failed for {}: {}", provider, url, err);
        ProviderOutcome::Failed
    }

    // ---- Providers históricos ----

    /// HackerNews Algolia — señal de interés de la comunidad tech.
    async fn hackernews(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://hn.algolia.com/api/v1/search?query={}&tags=story&hitsPerPage={}",
            urlencoding(query),
            per_page
        );
        let body: HnSearchResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("hackernews", &url, &e),
        };
        if body.nb_hits == 0 {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("hn_stories_mentioning_topic: {}", body.nb_hits)];
        for hit in body.hits.iter().take(3) {
            if let Some(title) = &hit.title {
                let pts = hit.points.unwrap_or(0);
                data_points.push(format!("hn_story: \"{}\" ({} pts)", title, pts));
            }
        }
        ProviderOutcome::Ok(make_source("HackerNews Algolia Search", url, data_points))
    }

    /// Wikipedia opensearch — conceptos relacionados y extracto de contexto.
    async fn wikipedia(&self, query: &str, _per_page: usize) -> ProviderOutcome {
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
        let body: WikiSearchResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("wikipedia", &url, &e),
        };
        let hits = &body.query.search;
        if hits.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("wikipedia_results: {}", hits.len())];
        for hit in hits.iter().take(5) {
            let snippet: String = hit.snippet.chars().take(200).collect();
            data_points.push(format!("wiki_result: \"{}\" — {}", hit.title, snippet));
        }
        let first_title = hits[0].title.replace(' ', "_");
        ProviderOutcome::Ok(make_source(
            &format!("Wikipedia ({})", lang),
            format!("https://{}.wikipedia.org/wiki/{}", lang, first_title),
            data_points,
        ))
    }

    /// arXiv — papers académicos (feed Atom, parseo mínimo sin dependencia XML).
    async fn arxiv(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://export.arxiv.org/api/query?search_query=all:{}&start=0&max_results={}",
            urlencoding(query),
            per_page
        );
        let text = match self.fetch_text(&url).await {
            Ok(t) => t,
            Err(e) => return self.http_failed("arxiv", &url, &e),
        };
        let feed: ArxivFeed = match quick_xml_parse(&text) {
            Some(f) => f,
            None => return ProviderOutcome::Failed,
        };
        if feed.entries.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("arxiv_papers_found: {}", feed.entries.len())];
        for entry in feed.entries.iter().take(per_page.min(5)) {
            let title = entry.title.clone().unwrap_or_default();
            let title = title.split_whitespace().collect::<Vec<_>>().join(" ");
            if !title.is_empty() {
                let pub_date = entry
                    .published
                    .as_deref()
                    .map(|p| p.chars().take(10).collect::<String>())
                    .unwrap_or_else(|| "n/d".to_string());
                let summary: String = entry
                    .summary
                    .as_deref()
                    .unwrap_or("")
                    .split_whitespace()
                    .collect::<Vec<_>>()
                    .join(" ")
                    .chars()
                    .take(220)
                    .collect();
                let id_str = entry.id.as_deref().unwrap_or("");
                data_points.push(format!(
                    "arxiv_paper: \"{}\" ({}) — {} [{}]",
                    title, pub_date, summary, id_str
                ));
            }
        }
        ProviderOutcome::Ok(make_source("arXiv API", url, data_points))
    }

    /// DuckDuckGo Instant Answer — abstract de conocimiento general.
    async fn duckduckgo(&self, query: &str) -> ProviderOutcome {
        let url = format!(
            "https://api.duckduckgo.com/?q={}&format=json&no_html=1&skip_disambig=1",
            urlencoding(query)
        );
        let body: DdgResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("duckduckgo", &url, &e),
        };
        if body.abstract_text.is_empty() {
            return ProviderOutcome::Empty;
        }
        let snippet: String = body.abstract_text.chars().take(400).collect();
        ProviderOutcome::Ok(make_source(
            "DuckDuckGo Instant Answer",
            if body.abstract_url.is_empty() {
                url
            } else {
                body.abstract_url
            },
            vec![format!("ddg_abstract: \"{}\"", snippet)],
        ))
    }

    /// GitHub Search API — repos relevantes ordenados por estrellas.
    async fn github_repos(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://api.github.com/search/repositories?q={}&sort=stars&order=desc&per_page={}",
            urlencoding(query),
            per_page
        );
        let mut req = self
            .http
            .get(&url)
            .header("Accept", "application/vnd.github+json");
        if let Ok(token) = std::env::var("GITHUB_TOKEN") {
            if !token.is_empty() {
                req = req.header("Authorization", format!("Bearer {}", token));
            }
        }
        let body: GhSearchResponse = match req.send().await {
            Ok(resp) if resp.status().is_success() => match resp.json().await {
                Ok(b) => b,
                Err(e) => return self.http_failed("github_repos", &url, &e.to_string()),
            },
            Ok(resp) => {
                return self.http_failed("github_repos", &url, &format!("HTTP {}", resp.status()))
            }
            Err(e) => return self.http_failed("github_repos", &url, &e.to_string()),
        };
        if body.total_count == 0 || body.items.is_empty() {
            return ProviderOutcome::Empty;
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
        ProviderOutcome::Ok(make_source("GitHub Search API", url, data_points))
    }

    /// GitHub READMEs — corpus real: baja el README de los top repos.
    async fn github_readmes(&self, query: &str) -> ProviderOutcome {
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
        let body: GhSearchResponse = match req.send().await {
            Ok(resp) if resp.status().is_success() => match resp.json().await {
                Ok(b) => b,
                Err(_) => return ProviderOutcome::Failed,
            },
            _ => return ProviderOutcome::Failed,
        };
        if body.items.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("github_top_repos: {}", body.items.len())];
        let mut fetched = 0;
        for item in body.items.iter().take(2) {
            let readme_url = format!("https://api.github.com/repos/{}/readme", item.full_name);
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
            return ProviderOutcome::Empty;
        }
        ProviderOutcome::Ok(make_source("GitHub READMEs", search_url, data_points))
    }

    /// Reddit search JSON — señal de comunidad (best-effort, puede 403).
    async fn reddit(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://www.reddit.com/search.json?q={}&sort=relevance&limit={}&t=year",
            urlencoding(query),
            per_page
        );
        let body: RedditSearchResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("reddit", &url, &e),
        };
        let children = &body.data.children;
        if children.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("reddit_posts_found: {}", children.len())];
        for child in children.iter().take(5) {
            let d = &child.data;
            data_points.push(format!(
                "reddit_post: r/{} \"{}\" ({} pts)",
                d.subreddit, d.title, d.score
            ));
        }
        ProviderOutcome::Ok(make_source("Reddit Search", url, data_points))
    }

    /// Stack Exchange API — preguntas técnicas (ideal para temas de código).
    async fn stackexchange(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q={}&site=stackoverflow&pagesize={}",
            urlencoding(query),
            per_page
        );
        let body: SeSearchResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("stackexchange", &url, &e),
        };
        if body.items.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("stackexchange_questions: {}", body.items.len())];
        for item in body.items.iter().take(5) {
            let link = item.link.as_deref().unwrap_or("");
            data_points.push(format!(
                "se_question: \"{}\" ({} pts, {} answers, answered={}) [{}]",
                item.title, item.score, item.answer_count, item.is_answered, link
            ));
        }
        ProviderOutcome::Ok(make_source("Stack Exchange API", url, data_points))
    }

    /// Semantic Scholar — papers con abstract y DOI (gratis, sin API key).
    async fn semanticscholar(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://api.semanticscholar.org/graph/v1/paper/search?query={}&limit={}&fields=title,abstract,year,url,externalIds",
            urlencoding(query),
            per_page
        );
        let body: SsResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("semanticscholar", &url, &e),
        };
        if body.data.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("semantic_scholar_papers: {}", body.total)];
        for paper in body.data.iter().take(5) {
            let title = paper.title.clone().unwrap_or_default();
            if title.is_empty() {
                continue;
            }
            let year = paper.year.map(|y| format!(" ({})", y)).unwrap_or_default();
            let doi = paper
                .external_ids
                .as_ref()
                .and_then(|e| e.doi.clone())
                .map(|d| format!(" doi:{}", d))
                .unwrap_or_default();
            let abstract_snippet: String = paper
                .abstract_text
                .as_deref()
                .unwrap_or("")
                .chars()
                .take(200)
                .collect();
            data_points.push(format!(
                "ss_paper: \"{}\"{}{} — {}",
                title, year, doi, abstract_snippet
            ));
        }
        ProviderOutcome::Ok(make_source("Semantic Scholar", url, data_points))
    }

    /// OpenAlex — índice abierto de ~250M trabajos académicos.
    async fn openalex(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://api.openalex.org/works?search={}&per-page={}&select=display_name,publication_year,doi",
            urlencoding(query),
            per_page
        );
        let body: OpenAlexResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("openalex", &url, &e),
        };
        if body.results.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("openalex_works: {}", body.meta.count)];
        for work in body.results.iter().take(per_page) {
            if let Some(name) = &work.display_name {
                let year = work
                    .publication_year
                    .map(|y| format!(" ({})", y))
                    .unwrap_or_default();
                let doi = work
                    .doi
                    .as_deref()
                    .map(|d| format!(" doi:{}", d.trim_start_matches("https://doi.org/")))
                    .unwrap_or_default();
                data_points.push(format!("openalex_work: \"{}\"{}{}", name, year, doi));
            }
        }
        ProviderOutcome::Ok(make_source("OpenAlex", url, data_points))
    }

    // ---- Providers nuevos: academic ----

    /// Europe PMC — literatura biomédica (MEDLINE, PMC, preprints). Cobertura
    /// bio/medicina mucho mejor que arXiv; incluye flag open-access.
    async fn europepmc(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://www.ebi.ac.uk/europepmc/webservices/rest/search?query={}&format=json&pageSize={}&resultType=core",
            urlencoding(query),
            per_page
        );
        let body: EuropePmcResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("europepmc", &url, &e),
        };
        if body.hit_count == 0 || body.result_list.result.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("europepmc_hits: {}", body.hit_count)];
        for r in body.result_list.result.iter().take(5) {
            let title = r.title.clone().unwrap_or_default().replace('\n', " ");
            if title.is_empty() {
                continue;
            }
            let year = r
                .pub_year
                .as_deref()
                .map(|y| format!(" ({})", y))
                .unwrap_or_default();
            let oa = if r.is_open_access.as_deref() == Some("Y") {
                " [OA]"
            } else {
                ""
            };
            let doi = r
                .doi
                .as_deref()
                .map(|d| format!(" doi:{}", d))
                .unwrap_or_default();
            data_points.push(format!("epmc_paper: \"{}\"{}{}{}", title, year, oa, doi));
        }
        ProviderOutcome::Ok(make_source("Europe PMC", url, data_points))
    }

    /// Crossref — metadatos DOI universales (papers, libros, datasets).
    /// Fuente de verdad para resolver identificadores académicos.
    async fn crossref(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://api.crossref.org/works?query={}&rows={}&select=DOI,title,published,URL,publisher",
            urlencoding(query),
            per_page
        );
        let body: CrossrefResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("crossref", &url, &e),
        };
        if body.message.items.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("crossref_works: {}", body.message.items.len())];
        for w in body.message.items.iter().take(5) {
            let title = w.title.first().cloned().unwrap_or_default();
            if title.is_empty() {
                continue;
            }
            let doi = w.doi.clone().unwrap_or_default();
            data_points.push(format!(
                "crossref_work: \"{}\" doi:{} — {}",
                title,
                doi,
                w.publisher.clone().unwrap_or_default()
            ));
        }
        ProviderOutcome::Ok(make_source("Crossref", url, data_points))
    }

    /// Unpaywall — post-pass: dado un DOI, devuelve la URL legal del PDF
    /// open-access. No responde a queries libres.
    async fn unpaywall_enrich(&self, dois: &[String]) -> ProviderOutcome {
        let mut data_points = Vec::new();
        for doi in dois.iter().take(UNPAYWALL_MAX_DOIS) {
            let url = format!(
                "https://api.unpaywall.org/v2/{}?email={}",
                urlencoding(doi),
                urlencoding(&unpaywall_email())
            );
            let body: UnpaywallResponse = match self.fetch_json(&url).await {
                Ok(b) => b,
                Err(e) => {
                    tracing::warn!("[WebResearch] unpaywall failed for {}: {}", doi, e);
                    continue;
                }
            };
            let is_oa = body.is_oa.unwrap_or(false);
            if !is_oa {
                data_points.push(format!("unpaywall: doi:{} → closed access", doi));
                continue;
            }
            let pdf = body
                .best_oa_location
                .as_ref()
                .and_then(|l| l.url_for_pdf.clone().or_else(|| l.url.clone()))
                .unwrap_or_default();
            data_points.push(format!("unpaywall_oa: doi:{} → {}", doi, pdf));
        }
        if data_points.is_empty() {
            return ProviderOutcome::Empty;
        }
        ProviderOutcome::Ok(make_source(
            "Unpaywall (OA resolution)",
            "https://unpaywall.org".to_string(),
            data_points,
        ))
    }

    // ---- Providers nuevos: news ----

    /// GDELT DOC 2.0 — noticias globales en tiempo real, gratis sin key.
    /// Cobertura: todos los medios del mundo, ventana de 7 días.
    async fn gdelt(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://api.gdeltproject.org/api/v2/doc/doc?query={}&mode=artlist&maxrecords={}&format=json&timespan=7d",
            urlencoding(query),
            per_page * 2
        );
        let body: GdeltResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("gdelt", &url, &e),
        };
        if body.articles.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("gdelt_articles: {}", body.articles.len())];
        for a in body.articles.iter().take(per_page) {
            let title: String = a.title.chars().take(160).collect();
            data_points.push(format!(
                "gdelt_news: \"{}\" — {} ({})",
                title, a.domain, a.seendate
            ));
        }
        ProviderOutcome::Ok(make_source("GDELT DOC 2.0", url, data_points))
    }

    /// Google News RSS — noticias recientes por idioma/región.
    /// Parseo RSS mínimo (mismo patrón que arXiv/Atom).
    async fn google_news(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let lang = if query.chars().any(|c| "áéíóúñü¿¡".contains(c)) {
            "es-419"
        } else {
            "en-US"
        };
        let gl = if lang == "es-419" { "UY" } else { "US" };
        let url = format!(
            "https://news.google.com/rss/search?q={}&hl={}&gl={}&ceid={}:{}",
            urlencoding(query),
            lang,
            gl,
            gl,
            lang
        );
        let text = match self.fetch_text(&url).await {
            Ok(t) => t,
            Err(e) => return self.http_failed("google_news", &url, &e),
        };
        let items = rss_items(&text, per_page);
        if items.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("google_news_items: {}", items.len())];
        for (title, link, date) in items.iter().take(per_page) {
            data_points.push(format!(
                "gnews: \"{}\" — {} ({})",
                title.chars().take(160).collect::<String>(),
                link,
                date
            ));
        }
        ProviderOutcome::Ok(make_source("Google News RSS", url, data_points))
    }

    // ---- Providers nuevos: data ----

    /// Wikidata — entidades y hechos estructurados verificables.
    /// `wbsearchentities` devuelve label+description para desambiguar.
    async fn wikidata(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://www.wikidata.org/w/api.php?action=wbsearchentities&search={}&language=en&format=json&limit={}",
            urlencoding(query),
            per_page
        );
        let body: WikiEntitiesResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("wikidata", &url, &e),
        };
        if body.search.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("wikidata_entities: {}", body.search.len())];
        for e in body.search.iter().take(per_page) {
            data_points.push(format!(
                "wikidata_entity: \"{}\" ({}) — {}",
                e.label, e.id, e.description
            ));
        }
        ProviderOutcome::Ok(make_source("Wikidata", url, data_points))
    }

    // ---- Providers nuevos: dev ----

    /// crates.io — crates de Rust ordenados por relevancia.
    async fn crates_io(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://crates.io/api/v1/crates?q={}&per_page={}&sort=downloads",
            urlencoding(query),
            per_page
        );
        let body: CratesResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("crates_io", &url, &e),
        };
        if body.crates.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("crates_found: {}", body.crates.len())];
        for c in body.crates.iter().take(per_page) {
            let desc: String = c
                .description
                .as_deref()
                .unwrap_or("")
                .chars()
                .take(120)
                .collect();
            let ver = c.max_version.as_deref().unwrap_or("?");
            data_points.push(format!(
                "crate: \"{}\" v{} ({} downloads, {} recientes) — {}",
                c.id, ver, c.downloads, c.recent_downloads, desc
            ));
        }
        ProviderOutcome::Ok(make_source("crates.io", url, data_points))
    }

    /// npm Registry — paquetes Node.js por relevancia.
    async fn npm(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://registry.npmjs.org/-/v1/search?text={}&size={}",
            urlencoding(query),
            per_page
        );
        let body: NpmSearchResponse = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("npm", &url, &e),
        };
        if body.objects.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("npm_packages_found: {}", body.total)];
        for o in body.objects.iter().take(per_page) {
            let p = &o.package;
            let desc: String = p
                .description
                .as_deref()
                .unwrap_or("")
                .chars()
                .take(120)
                .collect();
            let pkg_url = p
                .links
                .npm
                .clone()
                .unwrap_or_else(|| format!("https://www.npmjs.com/package/{}", p.name));
            data_points.push(format!(
                "npm_package: \"{}\" — {} ({})",
                p.name, desc, pkg_url
            ));
        }
        ProviderOutcome::Ok(make_source("npm Registry", url, data_points))
    }

    /// Hugging Face Hub — modelos de ML/AI por relevancia de búsqueda.
    /// Fuerte para temas de fine-tuning, LLMs, embeddings.
    async fn huggingface(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let url = format!(
            "https://huggingface.co/api/models?search={}&limit={}&full=false&sort=downloads",
            urlencoding(query),
            per_page
        );
        let body: Vec<HfModel> = match self.fetch_json(&url).await {
            Ok(b) => b,
            Err(e) => return self.http_failed("huggingface", &url, &e),
        };
        if body.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("hf_models_found: {}", body.len())];
        for m in body.iter().take(per_page) {
            let task = m
                .tags
                .iter()
                .find(|t| t.contains("pipeline") || t.contains("task"))
                .cloned()
                .unwrap_or_default();
            data_points.push(format!(
                "hf_model: \"{}\" ({} downloads, {} likes{})",
                m.id,
                m.downloads,
                m.likes,
                if task.is_empty() {
                    String::new()
                } else {
                    format!(" task:{}", task)
                }
            ));
        }
        ProviderOutcome::Ok(make_source("Hugging Face Hub", url, data_points))
    }

    /// Brave Search — web search real con snippets (requiere
    /// `BRAVE_SEARCH_API_KEY`; sin key → SkippedNoKey honesto).
    async fn brave(&self, query: &str, per_page: usize) -> ProviderOutcome {
        let Some(key) = brave_key() else {
            return ProviderOutcome::SkippedNoKey;
        };
        let url = format!(
            "https://api.search.brave.com/res/v1/web/search?q={}&count={}",
            urlencoding(query),
            per_page
        );
        let body: BraveResponse = match self
            .http
            .get(&url)
            .header("Accept", "application/json")
            .header("X-Subscription-Token", key)
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => match resp.json().await {
                Ok(b) => b,
                Err(e) => return self.http_failed("brave", &url, &e.to_string()),
            },
            Ok(resp) => return self.http_failed("brave", &url, &format!("HTTP {}", resp.status())),
            Err(e) => return self.http_failed("brave", &url, &e.to_string()),
        };
        if body.web.results.is_empty() {
            return ProviderOutcome::Empty;
        }
        let mut data_points = vec![format!("brave_results: {}", body.web.results.len())];
        for r in body.web.results.iter().take(per_page) {
            let snippet: String = r.description.chars().take(200).collect();
            data_points.push(format!(
                "brave_result: \"{}\" — {} — {}",
                r.title, r.url, snippet
            ));
        }
        ProviderOutcome::Ok(make_source("Brave Search", url, data_points))
    }
}

impl Default for WebResearchClient {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// Post-proceso: corroboración + caché
// ============================================================================

fn empty_result() -> ResearchResult {
    ResearchResult {
        sources: Vec::new(),
        source_providers: Vec::new(),
        provider_matrix: Vec::new(),
        corroboration: Corroboration {
            shared_identifiers: Vec::new(),
            category_coverage: BTreeMap::new(),
            sources_with_data: 0,
            providers_consulted: 0,
        },
        plan: Vec::new(),
        cache_hit: false,
    }
}

fn cache_get(key: &str) -> Option<ResearchResult> {
    let map = cache().lock().unwrap_or_else(|e| e.into_inner());
    map.get(key).and_then(|e| {
        if e.at.elapsed() < CACHE_TTL {
            Some(e.result.clone())
        } else {
            None
        }
    })
}

fn cache_put(key: String, result: ResearchResult) {
    let mut map = cache().lock().unwrap_or_else(|e| e.into_inner());
    if map.len() >= CACHE_MAX_ENTRIES {
        // Evicción simple: purga entradas vencidas; si sigue lleno, limpia
        // las más viejas hasta la mitad.
        let now = Instant::now();
        map.retain(|_, e| now.duration_since(e.at) < CACHE_TTL);
        if map.len() >= CACHE_MAX_ENTRIES {
            let mut entries: Vec<(String, Instant)> =
                map.iter().map(|(k, e)| (k.clone(), e.at)).collect();
            entries.sort_by_key(|(_, at)| *at);
            let drop_n = entries.len() / 2;
            for (k, _) in entries.into_iter().take(drop_n) {
                map.remove(&k);
            }
        }
    }
    map.insert(
        key,
        CacheEntry {
            at: Instant::now(),
            result,
        },
    );
}

/// Extrae DOIs de los data_points (formato `doi:10.xxxx/...` que emiten
/// los providers académicos, más DOIs bare).
fn collect_dois(sources: &[DataSource]) -> Vec<String> {
    let re = Regex::new(r#"(?i)(?:doi:\s*|https://doi\.org/)?(10\.\d{4,9}/[^\s"'<>)\]]+)"#)
        .unwrap_or_else(|_| Regex::new(r"10\.\d{4,9}/[^\s]+").unwrap());
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for s in sources {
        for dp in &s.data_points {
            for cap in re.captures_iter(dp) {
                if let Some(m) = cap.get(1) {
                    let doi = m
                        .as_str()
                        .trim_end_matches(['.', ',', ';', ')'])
                        .to_string();
                    if seen.insert(doi.clone()) {
                        out.push(doi);
                    }
                }
            }
        }
    }
    out
}

/// Construye la capa de corroboración: identificadores compartidos entre
/// fuentes + cobertura por categoría + conteos honestos.
fn build_corroboration(
    sources: &[DataSource],
    source_providers: &[String],
    health: &[ProviderHealth],
) -> Corroboration {
    // DOI regex + URL regex sobre data_points.
    let doi_re = Regex::new(r#"(?i)\b(10\.\d{4,9}/[^\s"'<>)\]]+)"#).unwrap();
    let url_re = Regex::new(r#"https?://[^\s"'<>)\]]+"#).unwrap();

    // key = "doi:10.xxxx/..." | "url:https://..." → (providers, mentions)
    let mut ids: HashMap<String, (HashSet<String>, usize)> = HashMap::new();
    for (i, s) in sources.iter().enumerate() {
        let provider = source_providers
            .get(i)
            .cloned()
            .unwrap_or_else(|| s.name.clone());
        let text = s.data_points.join(" ");
        for m in doi_re.captures_iter(&text) {
            let doi = m[1].trim_end_matches(['.', ',', ';', ')']).to_lowercase();
            let e = ids.entry(format!("doi:{}", doi)).or_default();
            e.0.insert(provider.clone());
            e.1 += 1;
        }
        for m in url_re.find_iter(&text) {
            let url = m
                .as_str()
                .trim_end_matches(['.', ',', ';', ')'])
                .to_string();
            // Ignorar URLs de la propia API (endpoint, no contenido).
            if url.contains("api.") || url.contains("/search?") || url.contains("export.arxiv") {
                continue;
            }
            let e = ids.entry(format!("url:{}", url)).or_default();
            e.0.insert(provider.clone());
            e.1 += 1;
        }
    }

    let mut shared: Vec<SharedIdentifier> = ids
        .into_iter()
        .filter(|(_, (provs, _))| provs.len() > 1)
        .map(|(key, (provs, mentions))| {
            let (kind, value) = key.split_once(':').unwrap_or(("id", key.as_str()));
            SharedIdentifier {
                kind: kind.to_string(),
                value: value.to_string(),
                providers: provs.into_iter().collect(),
                mentions,
            }
        })
        .collect();
    shared.sort_by(|a, b| b.mentions.cmp(&a.mentions).then(a.value.cmp(&b.value)));
    shared.truncate(10);

    let mut coverage = BTreeMap::new();
    for h in health.iter().filter(|h| h.status == "ok") {
        *coverage.entry(h.category.to_string()).or_insert(0u64) += 1;
    }

    Corroboration {
        shared_identifiers: shared,
        category_coverage: coverage,
        sources_with_data: sources.len(),
        providers_consulted: health.len(),
    }
}

// ============================================================================
// Normalización + parsing helpers
// ============================================================================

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
fn quick_xml_parse(xml: &str) -> Option<ArxivFeed> {
    let mut entries = Vec::new();
    for block in xml.split("<entry>").skip(1) {
        let block = block.split("</entry>").next().unwrap_or(block);
        let title = extract_tag(block, "title");
        let summary = extract_tag(block, "summary");
        let published = extract_tag(block, "published");
        let id = extract_tag(block, "id");
        entries.push(ArxivEntry {
            title,
            summary,
            published,
            id,
        });
        if entries.len() >= 10 {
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

/// Parsea items de un RSS 2.0 feed (Google News): devuelve
/// (title, link, pubDate) por item, decodificando las entidades XML
/// mínimas que usa Google News (&amp; &lt; &gt; &quot; &#39;).
fn rss_items(xml: &str, limit: usize) -> Vec<(String, String, String)> {
    let mut out = Vec::new();
    for block in xml.split("<item>").skip(1) {
        let block = block.split("</item>").next().unwrap_or(block);
        let title = extract_tag(block, "title").unwrap_or_default();
        let link = extract_tag(block, "link").unwrap_or_default();
        let date = extract_tag(block, "pubDate").unwrap_or_default();
        let title = decode_xml_entities(&title);
        if title.is_empty() {
            continue;
        }
        out.push((title, link, date));
        if out.len() >= limit {
            break;
        }
    }
    out
}

fn decode_xml_entities(s: &str) -> String {
    s.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
}

// ============================================================================
// Tests
// ============================================================================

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

    #[test]
    fn test_rss_items() {
        let xml = r#"<?xml version="1.0"?><rss><channel>
            <item><title>Noticia &amp; uno</title><link>https://news.google.com/x</link><pubDate>Fri, 20 Nov 2026</pubDate></item>
            <item><title>Otra</title><link>https://news.google.com/y</link><pubDate>Fri, 20 Nov 2026</pubDate></item>
        </channel></rss>"#;
        let items = rss_items(xml, 10);
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].0, "Noticia & uno");
        assert_eq!(items[0].1, "https://news.google.com/x");
    }

    #[test]
    fn test_detect_categories() {
        let cats = detect_categories("nuevo paper sobre cancer immunotherapy treatment");
        assert!(cats.contains("academic"));
        assert!(!cats.contains("dev"));

        let cats = detect_categories("error en crate serde async runtime rust");
        assert!(cats.contains("dev"));

        let cats = detect_categories("noticias de hoy sobre elecciones");
        assert!(cats.contains("news"));

        let cats = detect_categories("capital de uruguay y poblacion");
        assert!(cats.contains("data"));

        let cats = detect_categories("hola como estas");
        assert!(cats.is_empty());
    }

    #[test]
    fn test_plan_legacy_when_no_category() {
        let plan = plan_providers("asdf qwer zxcv", None, false);
        assert_eq!(plan.len(), ProviderId::LEGACY_PLAN.len());
        assert!(plan.contains(&ProviderId::Hackernews));
    }

    #[test]
    fn test_plan_academic_query() {
        let plan = plan_providers("fine-tuning llm medical study", None, false);
        assert!(plan.contains(&ProviderId::Arxiv));
        assert!(plan.contains(&ProviderId::Semanticscholar));
        assert!(plan.contains(&ProviderId::Europepmc));
        assert!(plan.contains(&ProviderId::Wikipedia)); // web siempre
        assert!(!plan.contains(&ProviderId::CratesIo));
    }

    #[test]
    fn test_plan_all_filter() {
        let f = vec!["all".to_string()];
        let plan = plan_providers("anything", Some(&f), false);
        assert_eq!(plan.len(), ProviderId::QUERY_PROVIDERS.len());
    }

    #[test]
    fn test_plan_deep_is_all() {
        let plan = plan_providers("hola", None, true);
        assert_eq!(plan.len(), ProviderId::QUERY_PROVIDERS.len());
    }

    #[test]
    fn test_collect_dois() {
        let ds = DataSource {
            name: "test".into(),
            url: "x".into(),
            retrieval_date: Utc::now(),
            data_points: vec![
                "ss_paper: \"X\" doi:10.1234/abc.567".into(),
                "doi:10.9999/xyz.111 más texto".into(),
                "sin doi aca".into(),
            ],
            is_validated: true,
        };
        let dois = collect_dois(&[ds]);
        assert_eq!(dois.len(), 2);
        assert!(dois.iter().any(|d| d.starts_with("10.1234/")));
        assert!(dois.iter().any(|d| d.starts_with("10.9999/")));
    }

    #[test]
    fn test_corroboration_shared_doi() {
        let mk = |name: &str, prov: &str, dp: &str| {
            (
                DataSource {
                    name: name.into(),
                    url: "u".into(),
                    retrieval_date: Utc::now(),
                    data_points: vec![dp.to_string()],
                    is_validated: true,
                },
                prov.to_string(),
            )
        };
        let (s1, p1) = mk("S2", "semanticscholar", "paper doi:10.1234/abc");
        let (s2, p2) = mk("OA", "openalex", "work doi:10.1234/abc");
        let (s3, p3) = mk("CR", "crossref", "work doi:10.1234/abc");
        let sources = vec![s1, s2, s3];
        let providers = vec![p1, p2, p3];
        let health = vec![ProviderHealth {
            provider: "x",
            name: "x",
            category: "academic",
            tier: "primary",
            status: "ok",
            latency_ms: 1,
            results: 1,
        }];
        let c = build_corroboration(&sources, &providers, &health);
        assert_eq!(c.shared_identifiers.len(), 1);
        assert_eq!(c.shared_identifiers[0].providers.len(), 3);
        assert_eq!(c.category_coverage.get("academic"), Some(&1));
    }
}
