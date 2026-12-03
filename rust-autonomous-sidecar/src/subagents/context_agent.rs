//! ContextAgent — ensamblado de contexto canónico SIN generación LLM.
//!
//! Resuelve la mitad del pipeline RAG que no necesita al modelo: retrieval
//! sobre `.agents/training/canonical` + docs del repo, ranking por keywords
//! (u opcionalmente híbrido keyword+embeddings) y ensamblado del bloque de
//! contexto listo para inyectar en cualquier prompt o consumidor.
//!
//! Por qué existe: la generación Ollama en CPU tarda ~300s por llamada; el
//! retrieval tarda milisegundos. Los consumidores que solo necesitan
//! "qué sabe el sistema sobre X" (routing, dedup, pre-fetch para un LLM
//! externo, respuestas deterministas) no deberían pagar el costo de
//! generación. `mode="synthesize"` queda explícitamente fuera: para texto
//! libre usar los PanelRagAgent con `mode="llm"` o el provider externo.
//!
//! `assemble_context()` es la función compartida: la usa este agente y el
//! fast-path determinista de `predictions::execute_rag_agent` — una sola
//! implementación de retrieval+formato para todo el sidecar.
//!
//! Parámetros de task:
//! - `query` (string): consulta directa. Si falta, se arma desde
//!   task_type + parameters + context (mismo criterio que rag_query).
//! - `focus` (string): foco adicional para afinar la query de retrieval.
//! - `k` (number, default 8, clamp 1..=25): ejemplos a recuperar.
//! - `semantic` (bool, default false): intenta retrieve híbrido con
//!   embeddings nomic-embed-text vía Ollama `/api/embed`. Si el índice no
//!   está listo o el embed falla, degrada a keyword — nunca bloquea.

use super::predictions;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use rust_shared_modules::llm::canonical_rag::CanonicalDataset;
use rust_shared_modules::llm::canonical_rag::CanonicalExample;

/// Resultado del ensamblado de contexto (sin generación).
pub(crate) struct ContextPack {
    pub query: String,
    pub examples: Vec<CanonicalExample>,
    pub few_shot: String,
    pub context: String,
    pub semantic_used: bool,
    pub dataset_len: usize,
    /// Score del mejor ejemplo híbrido (0..~1). None si no hubo retrieval.
    pub evidence_score: Option<f32>,
    /// true si evidence_score >= BYEBUT_RAG_MIN_SCORE (default 0.2).
    pub sufficient_evidence: bool,
    /// Prefijo de dominio aplicado al retrieval (None = sin filtro).
    pub domain_filter: Option<String>,
    /// Citas compactas (domain + source_file) de los ejemplos usados —
    /// capa E: outputs citables y auditables.
    pub citations: Vec<serde_json::Value>,
}

/// Retrieval + formato few-shot sobre el dataset canónico.
/// Compartido por ContextAgent, ContextBrokerAgent y el fast-path de
/// los PanelRagAgent. `semantic=true` intenta un embed de la query
/// (opt-in; degrada a keyword). Wrapper de `assemble_context_scored`
/// sin filtro de dominio.
pub(crate) async fn assemble_context(
    dataset: &CanonicalDataset,
    query: &str,
    k: usize,
    semantic: bool,
    caller: &str,
) -> ContextPack {
    assemble_context_scored(dataset, query, k, semantic, None, Some(caller)).await
}

/// Igual que `assemble_context` pero con `domain_filter` (prefijo de
/// `example.domain`, p.ej. "doc:" o "knowledge:health") y scores de
/// evidencia para abstención honesta. `BYEBUT_RAG_MIN_SCORE`
/// (default 0.2) define el piso de `sufficient_evidence` — en el
/// camino keyword-only el score es kw_norm puro (escala distinta, ver
/// `canonical_rag::retrieve_hybrid_scored`).
pub(crate) async fn assemble_context_scored(
    dataset: &CanonicalDataset,
    query: &str,
    k: usize,
    semantic: bool,
    domain_filter: Option<&str>,
    caller: Option<&str>,
) -> ContextPack {
    let mut semantic_used = false;
    let mut query_vec: Option<Vec<f32>> = None;
    if semantic && dataset.semantic_index_ready() {
        // Misma resolución que el rebuild del índice: BYEBUT_EMBED_URL
        // → BYEBUT_EMBED_OLLAMA_URL (legacy) → BYEBUT_LLM_URL →
        // BYEBUT_OLLAMA_URL → OLLAMA_URL → default :8092.
        let base = std::env::var("BYEBUT_EMBED_URL")
            .ok()
            .filter(|u| !u.trim().is_empty())
            .or_else(|| {
                std::env::var("BYEBUT_EMBED_OLLAMA_URL")
                    .ok()
                    .filter(|u| !u.trim().is_empty())
            })
            .or_else(|| {
                std::env::var("BYEBUT_LLM_URL")
                    .ok()
                    .filter(|u| !u.trim().is_empty())
            })
            .or_else(|| {
                std::env::var("BYEBUT_OLLAMA_URL")
                    .ok()
                    .filter(|u| !u.trim().is_empty())
            })
            .or_else(|| std::env::var("OLLAMA_URL").ok().filter(|u| !u.trim().is_empty()))
            .unwrap_or_else(|| "http://127.0.0.1:8092".to_string());
        let model = std::env::var("BYEBUT_EMBED_MODEL")
            .unwrap_or_else(|_| "nomic-embed-text:latest".to_string());
        query_vec = rust_shared_modules::llm::canonical_rag::ollama_embed(
            &base,
            &model,
            &[query.to_string()],
        )
        .await
        .ok()
        .and_then(|mut v| v.pop());
        semantic_used = query_vec.is_some();
    }

    // MMR (Maximal Marginal Relevance): fetch k*3 candidatos y
    // diversifica a k — evita que los ejemplos sean clones del mismo
    // tema. Default on; `BYEBUT_RAG_MMR=off` desactiva,
    // `BYEBUT_RAG_MMR_LAMBDA` (default 0.7) ajusta relevancia vs diversidad.
    let mmr_on = std::env::var("BYEBUT_RAG_MMR")
        .map(|v| !v.eq_ignore_ascii_case("off"))
        .unwrap_or(true);
    let fetch_k = if mmr_on { (k * 3).max(k + 1) } else { k };
    let scored = dataset.retrieve_hybrid_scored(
        query,
        fetch_k,
        query_vec.as_deref(),
        domain_filter,
    );
    // scored es OWNED (Vec<(f32, CanonicalExample)>) — retrieve puede
    // venir del backend FTS donde no hay refs estables al corpus.
    let scored: Vec<(f32, CanonicalExample)> = if mmr_on && scored.len() > k {
        let lambda: f32 = std::env::var("BYEBUT_RAG_MMR_LAMBDA")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(0.7);
        rust_shared_modules::llm::canonical_rag::mmr_select(&scored, k, lambda)
    } else {
        scored.into_iter().take(k).collect()
    };
    let evidence_score = scored.first().map(|(s, _)| *s);
    let min_score: f32 = std::env::var("BYEBUT_RAG_MIN_SCORE")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(0.2);
    let sufficient_evidence = evidence_score.is_some_and(|s| s >= min_score);

    let examples: Vec<CanonicalExample> = scored
        .iter()
        .map(|(_, ex)| ex.clone())
        .collect();
    let few_shot = dataset.format_few_shot_for(&examples, caller);

    let mut context = String::new();
    if !few_shot.is_empty() {
        context.push_str(&few_shot);
    }
    context.push_str(&format!("Consulta: {}\n", query));

    let citations: Vec<serde_json::Value> = examples
        .iter()
        .map(|ex| {
            serde_json::json!({
                "domain": ex.domain,
                "source_file": ex.source_file,
            })
        })
        .collect();

    ContextPack {
        query: query.to_string(),
        examples,
        few_shot,
        context,
        semantic_used,
        dataset_len: dataset.len(),
        evidence_score,
        sufficient_evidence,
        domain_filter: domain_filter.map(str::to_string),
        citations,
    }
}

pub struct ContextAgent;

#[async_trait]
impl Subagent for ContextAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let dataset = match predictions::canonical_dataset() {
            Ok(d) => d,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("Canonical dataset no disponible: {e}"),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let focus = task
            .parameters
            .get("focus")
            .and_then(|v| v.as_str())
            .unwrap_or("ensamblar el contexto canónico más relevante");
        let query = task
            .parameters
            .get("query")
            .and_then(|v| v.as_str())
            .map(|q| q.to_string())
            .unwrap_or_else(|| predictions::rag_query(task, focus));

        let k = task
            .parameters
            .get("k")
            .and_then(|v| v.as_u64())
            .unwrap_or(8)
            .clamp(1, 25) as usize;

        let semantic = task
            .parameters
            .get("semantic")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

        // Filtro de dominio opcional: prefijo de example.domain
        // ("doc:", "knowledge:health", "business", ...).
        let domain_filter = task
            .parameters
            .get("domain")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let pack = assemble_context_scored(
            &dataset,
            &query,
            k,
            semantic,
            domain_filter.as_deref(),
            Some("ContextAgent"),
        )
        .await;

        let examples_json: Vec<serde_json::Value> = pack
            .examples
            .iter()
            .map(|ex| {
                serde_json::json!({
                    "domain": ex.domain,
                    "source_file": ex.source_file,
                    "query": ex.query.chars().take(500).collect::<String>(),
                    "output": ex.output.chars().take(1500).collect::<String>(),
                })
            })
            .collect();

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            serde_json::json!({
                "simulated": false,
                "mode": "deterministic_context",
                "llm_generation": false,
                "query": pack.query,
                "k_requested": k,
                "rag_examples": pack.examples.len(),
                "dataset_size": pack.dataset_len,
                "semantic_rag": pack.semantic_used,
                "evidence_score": pack.evidence_score,
                "sufficient_evidence": pack.sufficient_evidence,
                "domain_filter": pack.domain_filter,
                "citations": pack.citations,
                "context": pack.context,
                "few_shot": pack.few_shot,
                "examples": examples_json,
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "ContextAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "context_assembly".to_string(),
            "rag_retrieval".to_string(),
            "deterministic_context".to_string(),
            "canonical_dataset".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ContextAgent)
    }
}
