//! Agentes de búsqueda e investigación REALES — reemplazan los stubs
//! hardcodeados de `investigation.rs` (movido a `_attic/`).
//!
//! Ambos delegan en `rust-prediction-sidecar:8087`
//! `POST /api/v1/predictions/research/query`, que consulta hasta 19
//! proveedores públicos en paralelo con query planner, circuit breaker,
//! caché y corroboración: académico (arXiv, Semantic Scholar, OpenAlex,
//! Europe PMC, Crossref, Unpaywall), noticias (GDELT, Google News RSS),
//! dev (GitHub, crates.io, npm, Hugging Face, StackExchange), datos
//! (Wikidata) y comunidad (HackerNews, Reddit, Wikipedia, DuckDuckGo,
//! Brave opcional).
//!
//! - `WebSearchAgent`: búsqueda web general (interpret=false — rápido,
//!   solo evidencia; la interpretación LLM queda opt-in vía parámetro).
//! - `DocumentationAgent`: búsqueda orientada a documentación técnica
//!   (agrega `site:` docs.rs / docs.microsoft.com / developer.mozilla.org
//!   según el parámetro `doc_source`).

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;

const DEFAULT_SIDECAR: &str = "http://127.0.0.1:8087";

fn sidecar_url() -> String {
    std::env::var("RUST_PREDICTION_SIDECAR_URL")
        .unwrap_or_else(|_| DEFAULT_SIDECAR.to_string())
        .trim_end_matches('/')
        .to_string()
}

/// Timeout generoso: la investigación toca decenas de APIs externas en
/// paralelo; en la práctica responde en ~30-120s (más con depth=deep).
pub(crate) fn timeout_secs(task: &Task) -> u64 {
    task.parameters
        .get("timeout_secs")
        .and_then(|v| v.as_u64())
        .unwrap_or(180)
}

/// Ejecuta la query contra :8087 research/query y devuelve el JSON crudo
/// de fuentes + findings. `interpret` queda en false por defecto — el
/// caller puede pedir interpretación LLM con `parameters.interpret=true`
/// (tarda minutos en CPU; preferir el endpoint async para eso).
pub(crate) async fn run_research(task: &Task, query: &str) -> Result<serde_json::Value, String> {
    let interpret = task
        .parameters
        .get("interpret")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    // learn=false: la evidencia web cruda no es knowledge curado — solo se
    // destila al dataset cuando hay interpretación LLM (interpret=true).
    let learn = interpret;

    // Passthrough opcional del research service: filtro de providers y
    // profundidad ("fast"|"deep").
    let mut payload = json!({
        "query": query,
        "interpret": interpret,
        "learn": learn,
    });
    if let Some(sources) = task.parameters.get("sources").and_then(|v| v.as_str()) {
        payload["sources"] = json!(sources);
    }
    if let Some(depth) = task.parameters.get("depth").and_then(|v| v.as_str()) {
        payload["depth"] = json!(depth);
    }
    // `mode="llm"` activa la síntesis LLM de dos pasadas en :8087
    // (domain_predictors.rs). Sin este passthrough el swarm solo podía
    // pedir el fast-path determinista aunque el caller lopidara.
    if let Some(mode) = task.parameters.get("mode").and_then(|v| v.as_str()) {
        payload["mode"] = json!(mode);
    }
    if let Some(repo) = task
        .parameters
        .get("repo")
        .and_then(|v| v.as_str())
        .or_else(|| {
            task.context
                .as_ref()
                .and_then(|c| c.get("repo"))
                .and_then(|v| v.as_str())
        })
    {
        payload["repo"] = json!(repo);
    }

    // Wake-on-demand: si :8087 está asleep (power governor), ensure lo
    // despierta antes del request. En caliente cuesta ~1ms.
    let base = sidecar_url();
    crate::power::ensure_url(&base).await;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs(task)))
        .build()
        .map_err(|e| format!("HTTP client: {e}"))?;

    // Reintento acotado: :8087 puede estar CPU-saturado o despertando
    // (power governor) — un 5xx/timeout transitorio no debería matar la
    // ejecución del agente. Solo reintenta fallos de transporte y 5xx;
    // 4xx es error del caller y no se reintenta.
    let max_attempts = task
        .parameters
        .get("max_attempts")
        .and_then(|v| v.as_u64())
        .unwrap_or(2)
        .clamp(1, 4) as u32;
    let mut last_err = String::new();
    let mut resp_opt = None;
    for attempt in 0..max_attempts {
        if attempt > 0 {
            tokio::time::sleep(std::time::Duration::from_secs(2)).await;
        }
        let mut attempt_req = client
            .post(format!("{}/api/v1/predictions/research/query", base))
            .json(&payload);
        // :8087 exige X-Sidecar-Key en /api/v1/predictions/* — sin header da 401.
        if let Some(key) = std::env::var("SIDECAR_API_KEY").ok().filter(|k| !k.trim().is_empty()) {
            attempt_req = attempt_req.header("X-Sidecar-Key", key);
        }
        match attempt_req.send().await {
            Ok(r) if r.status().is_success() => {
                resp_opt = Some(r);
                break;
            }
            Ok(r) => {
                let status = r.status();
                last_err = format!("research/query HTTP {status}");
                if status.is_client_error() {
                    break;
                }
            }
            Err(e) => {
                last_err = format!("research/query request failed: {e}");
            }
        }
    }
    let resp = resp_opt.ok_or(last_err)?;

    resp.json::<serde_json::Value>()
        .await
        .map_err(|e| format!("research/query bad JSON: {e}"))
}

pub(crate) fn extract_query(task: &Task, fallback: &str) -> String {
    task.parameters
        .get("query")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .or_else(|| {
            task.context
                .as_ref()
                .and_then(|c| c.get("query"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
        })
        .unwrap_or_else(|| fallback.to_string())
}

// ─── WebSearchAgent ────────────────────────────────────────────────────

pub struct WebSearchAgent;

#[async_trait]
impl Subagent for WebSearchAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let query = extract_query(task, &format!("{} {}", task.task_type, task.task_id));

        match run_research(task, &query).await {
            Ok(mut data) => {
                data["simulated"] = json!(false);
                data["agent"] = json!("WebSearchAgent");
                data["sources_count"] = data["sources_retrieved"].clone();
                SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    data,
                    start.elapsed().as_millis() as u64,
                )
            }
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("Web research failed: {e}"),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "WebSearchAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "web_search".to_string(),
            "multi_source_research".to_string(),
            "hn_wikipedia_arxiv_ddg_github_reddit_stackexchange".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(WebSearchAgent)
    }
}

// ─── DocumentationAgent ────────────────────────────────────────────────

/// Búsqueda de documentación técnica. `parameters.doc_source`:
/// "auto" (default), "rust" (docs.rs), "js" (MDN), "ms" (MS Learn),
/// "python" (docs.python.org), "crate:<name>" (docs.rs/<name>).
/// La restricción de fuente se aplica como filtro sobre las URLs
/// devueltas — las fuentes consultadas son las mismas 7 públicas.
pub struct DocumentationAgent;

impl DocumentationAgent {
    fn scoped_query(task: &Task, base: &str) -> String {
        let source = task
            .parameters
            .get("doc_source")
            .and_then(|v| v.as_str())
            .unwrap_or("auto");
        match source {
            "rust" => format!("{} site:docs.rs OR docs.rs", base),
            "js" | "mdn" => format!("{} site:developer.mozilla.org", base),
            "ms" | "dotnet" => format!("{} site:learn.microsoft.com", base),
            "python" => format!("{} site:docs.python.org", base),
            other if other.starts_with("crate:") => {
                format!("{} {} docs.rs", base, &other[6..])
            }
            _ => base.to_string(),
        }
    }
}

#[async_trait]
impl Subagent for DocumentationAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let base = extract_query(task, &format!("{} documentation", task.task_type));
        let query = Self::scoped_query(task, &base);

        match run_research(task, &query).await {
            Ok(mut data) => {
                // Filtrar findings/URLs por relevancia documental cuando
                // hay doc_source explícito (las APIs no siempre respetan
                // site: — filtrado local honesto).
                if let Some(source) = task.parameters.get("doc_source").and_then(|v| v.as_str()) {
                    if source != "auto" {
                        if let Some(findings) = data.get_mut("findings").and_then(|f| f.as_array_mut()) {
                            findings.retain(|f| {
                                let s = f.as_str().unwrap_or("").to_lowercase();
                                s.contains("doc") || s.contains("readme") || s.contains("example")
                                    || s.contains("guide") || s.contains("reference")
                                    || s.contains("api") || s.contains("crate")
                            });
                        }
                    }
                }
                data["simulated"] = json!(false);
                data["agent"] = json!("DocumentationAgent");
                data["query_scoped"] = json!(query);
                SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    data,
                    start.elapsed().as_millis() as u64,
                )
            }
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("Documentation research failed: {e}"),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "DocumentationAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "documentation_search".to_string(),
            "api_reference".to_string(),
            "crate_docs".to_string(),
            "multi_source_research".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(DocumentationAgent)
    }
}
