//! ContextBrokerAgent — broker de contexto multi-fuente.
//!
//! El eslabón que faltaba entre "buscar" y "generar": un agente pide
//! contexto → el broker delega EN PARALELO a las dos fuentes reales
//! (dataset canónico vía `assemble_context` + investigación web vía
//! `search_agents::run_research` → :8087 research/query → 7 APIs públicas),
//! mergea con provenance, deduplica y devuelve UN paquete de contexto
//! ordenado que cualquier agente consumidor puede usar.
//!
//! Degradación honesta: si el web research falla (:8087 caído, timeout),
//! el broker devuelve igual el contexto canónico con `web.degraded` —
//! nunca inventa fuentes. Solo falla si AMBAS fuentes fallan.
//!
//! Handoff: el resultado incluye `context`/`assembled_context` pensado
//! para `parameters.chain` con `context_from_previous: true` — el agente
//! siguiente recibe el paquete sin re-buscar. Los PanelRagAgent en modo
//! LLM lo consumen directamente como prompt few-shot.
//!
//! Parámetros de task:
//! - `query` (string): consulta. Default: task_type + parameters.
//! - `focus`, `k` (default 6, max 25): ejemplos canónicos.
//! - `semantic` (bool): retrieve híbrido con embeddings (opt-in).
//! - `web` (bool, default true): incluir investigación web :8087.
//! - `interpret`, `timeout_secs`: passthrough a research/query.

use super::context_agent;
use super::predictions;
use super::search_agents;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;

pub struct ContextBrokerAgent;

#[async_trait]
impl Subagent for ContextBrokerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let name = self.name();

        let query = search_agents::extract_query(task, &predictions::rag_query(task, "contexto integral"));
        let k = task
            .parameters
            .get("k")
            .and_then(|v| v.as_u64())
            .unwrap_or(6)
            .clamp(1, 25) as usize;
        let semantic = task
            .parameters
            .get("semantic")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let want_web = task
            .parameters
            .get("web")
            .and_then(|v| v.as_bool())
            .unwrap_or(true);

        // ── Delegación en paralelo: canónico + web ────────────────────
        let canonical_fut = async {
            let t = std::time::Instant::now();
            let dataset = predictions::canonical_dataset()?;
            let pack = context_agent::assemble_context(&dataset, &query, k, semantic).await;
            Ok::<_, String>((pack, t.elapsed().as_millis() as u64))
        };
        let web_fut = async {
            let t = std::time::Instant::now();
            let res = if want_web {
                search_agents::run_research(task, &query).await
            } else {
                Err("web=false".to_string())
            };
            (res, t.elapsed().as_millis() as u64)
        };
        let (canonical_res, (web_res, web_ms)) = tokio::join!(canonical_fut, web_fut);

        // ── Canonical pack ────────────────────────────────────────────
        let (canonical_json, canonical_context, canonical_degraded, canonical_ms) = match canonical_res {
            Ok((pack, ms)) => {
                let examples_json: Vec<serde_json::Value> = pack
                    .examples
                    .iter()
                    .map(|ex| {
                        json!({
                            "origin": "canonical",
                            "domain": ex.domain,
                            "source_file": ex.source_file,
                            "query": ex.query.chars().take(500).collect::<String>(),
                            "output": ex.output.chars().take(1500).collect::<String>(),
                        })
                    })
                    .collect();
                (
                    json!({
                        "examples": examples_json,
                        "count": pack.examples.len(),
                        "dataset_size": pack.dataset_len,
                        "semantic_rag": pack.semantic_used,
                    }),
                    pack.context,
                    None,
                    ms,
                )
            }
            Err(e) => (
                json!({ "examples": [], "count": 0 }),
                String::new(),
                Some(format!("canonical: {e}")),
                0,
            ),
        };

        // ── Web evidence ──────────────────────────────────────────────
        let web_json = match web_res {
            Ok(data) => {
                let sources = data
                    .get("sources")
                    .and_then(|s| s.as_array())
                    .cloned()
                    .unwrap_or_default();
                let findings = data
                    .get("findings")
                    .and_then(|f| f.as_array())
                    .cloned()
                    .unwrap_or_default();
                // Dedup honesto: findings idénticos (normalizados) se
                // colapsan — las 7 APIs a veces devuelven el mismo hit.
                let mut seen = std::collections::HashSet::new();
                let deduped: Vec<serde_json::Value> = findings
                    .into_iter()
                    .filter(|f| {
                        let key = f
                            .as_str()
                            .unwrap_or("")
                            .to_lowercase()
                            .split_whitespace()
                            .collect::<Vec<_>>()
                            .join(" ");
                        seen.insert(key)
                    })
                    .collect();
                json!({
                    "sources_retrieved": data.get("sources_retrieved").cloned().unwrap_or(json!(sources.len())),
                    "sources": sources,
                    "findings": deduped,
                    "findings_count": deduped.len(),
                    "degraded": null,
                })
            }
            Err(e) if e == "web=false" => json!({ "skipped": true, "degraded": null }),
            Err(e) => json!({ "sources_retrieved": 0, "sources": [], "findings": [], "findings_count": 0, "degraded": e }),
        };

        // ── Paquete unificado ─────────────────────────────────────────
        let mut context = String::new();
        if !canonical_context.is_empty() {
            context.push_str("=== CONTEXTO CANÓNICO BYEBUT ===\n");
            context.push_str(&canonical_context);
            context.push('\n');
        }
        if let Some(findings) = web_json.get("findings").and_then(|f| f.as_array()) {
            if !findings.is_empty() {
                context.push_str("=== EVIDENCIA WEB (7 fuentes públicas) ===\n");
                for f in findings.iter().take(30) {
                    let s = f.as_str().unwrap_or("");
                    context.push_str(&format!("- {}\n", s.chars().take(220).collect::<String>()));
                }
                context.push('\n');
            }
        }
        if context.is_empty() {
            return SubagentResult::failure(
                task.task_id.clone(),
                name,
                format!(
                    "Broker sin fuentes: canonical={}, web={}",
                    canonical_degraded.as_deref().unwrap_or("ok"),
                    web_json.get("degraded").and_then(|d| d.as_str()).unwrap_or("ok")
                ),
                start.elapsed().as_millis() as u64,
            );
        }

        let total_ms = start.elapsed().as_millis() as u64;
        SubagentResult::success(
            task.task_id.clone(),
            name,
            json!({
                "simulated": false,
                "mode": "context_broker",
                "llm_generation": false,
                "query": query,
                "context": context,
                // Alias para el handoff de chain (context_from_previous).
                "assembled_context": context,
                "canonical": canonical_json,
                "web": web_json,
                "canonical_degraded": canonical_degraded,
                "timings_ms": { "canonical": canonical_ms, "web": web_ms, "total": total_ms },
                "suggested_next": if web_json.get("degraded").and_then(|d| d.as_str()).is_some() {
                    "ContextAgent (canónico puro) o PredictionsAgent con mode=fast"
                } else {
                    "PredictionsAgent/PanelRagAgent via chain con context_from_previous"
                },
            }),
            total_ms,
        )
    }

    fn name(&self) -> String {
        "ContextBrokerAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "context_broker".to_string(),
            "multi_source_context".to_string(),
            "canonical_rag".to_string(),
            "web_research".to_string(),
            "context_handoff".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        6
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ContextBrokerAgent)
    }
}
