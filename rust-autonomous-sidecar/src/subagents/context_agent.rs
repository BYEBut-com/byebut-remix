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
}

/// Retrieval + formato few-shot sobre el dataset canónico.
/// Compartido por ContextAgent y el fast-path de los PanelRagAgent.
/// `semantic=true` intenta un embed de la query (opt-in; degrada a keyword).
pub(crate) async fn assemble_context(
    dataset: &CanonicalDataset,
    query: &str,
    k: usize,
    semantic: bool,
) -> ContextPack {
    let mut semantic_used = false;
    let mut query_vec: Option<Vec<f32>> = None;
    if semantic && dataset.semantic_index_ready() {
        let base = std::env::var("BYEBUT_OLLAMA_URL")
            .ok()
            .filter(|u| !u.trim().is_empty())
            .or_else(|| std::env::var("OLLAMA_URL").ok().filter(|u| !u.trim().is_empty()))
            .unwrap_or_else(|| "http://127.0.0.1:11434".to_string());
        let model = std::env::var("BYEBUT_EMBED_MODEL")
            .unwrap_or_else(|_| "nomic-embed-text".to_string());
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

    let examples: Vec<CanonicalExample> = dataset
        .retrieve_hybrid(query, k, query_vec.as_deref())
        .into_iter()
        .cloned()
        .collect();
    let few_shot = dataset.format_few_shot(
        &examples.iter().collect::<Vec<_>>(),
    );

    let mut context = String::new();
    if !few_shot.is_empty() {
        context.push_str(&few_shot);
    }
    context.push_str(&format!("Consulta: {}\n", query));

    ContextPack {
        query: query.to_string(),
        examples,
        few_shot,
        context,
        semantic_used,
        dataset_len: dataset.len(),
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

        let pack = assemble_context(&dataset, &query, k, semantic).await;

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
