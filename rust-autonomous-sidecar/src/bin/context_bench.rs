//! Benchmark de velocidad y efectividad del pipeline de contexto.
//!
//! Mide:
//! 1. Carga del CanonicalDataset (jsonl + docs del repo).
//! 2. Latencia de retrieve() keyword por query de prueba.
//! 3. Hit-rate (efectividad): % de queries con >=1 ejemplo recuperado,
//!    más los top-3 dominios por query para evaluación cualitativa.
//! 4. Latencia end-to-end del ContextAgent vía SubagentOrchestrator.
//! 5. Latencia del fast-path de un PanelRagAgent (mismo retrieve, modo
//!    determinista default) para comparación directa.
//! 6. Opcional (--llm): una generación Ollama real para comparar el
//!    costo de la vía LLM (~minutos en CPU).
//!
//! Uso: cargo run -p rust-autonomous-sidecar --bin context_bench [-- --llm]

use rust_autonomous_sidecar::subagents::{SubagentOrchestrator, Task};
use rust_shared_modules::llm::canonical_rag::CanonicalDataset;
use std::collections::HashMap;
use std::path::PathBuf;
use std::time::Instant;

const PROBES: &[&str] = &[
    "blockchain L1 consensus proof of impact",
    "subagentes orchestrator autonomous sidecar",
    "sistema de marketing autónomo",
    "UDLP Uruguay digital legislative protocol",
    "canonical RAG dataset training",
    "code generation agent Ollama",
    "carbon credits marketplace",
    "zxqwv unrelated nonsense query",
];

fn task(task_type: &str, agent: &str, query: &str, extra: &[(&str, serde_json::Value)]) -> Task {
    let mut parameters = HashMap::new();
    parameters.insert("query".to_string(), serde_json::json!(query));
    for (k, v) in extra {
        parameters.insert(k.to_string(), v.clone());
    }
    Task {
        task_id: format!("bench-{}", task_type),
        task_type: task_type.to_string(),
        parameters,
        context: None,
        required_capability: None,
        agent_name: Some(agent.to_string()),
    }
}

#[tokio::main]
async fn main() {
    let with_llm = std::env::args().any(|a| a == "--llm");
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");

    // ── 1. Dataset load ──────────────────────────────────────────────
    let t = Instant::now();
    let dataset = CanonicalDataset::load_repo(&root).expect("canonical dataset must load");
    println!(
        "[dataset] {} ejemplos indexados en {:?}",
        dataset.len(),
        t.elapsed()
    );

    // ── 2+3. Retrieve latency + hit-rate + relevancia ────────────────
    let mut hits = 0usize;
    let mut total_us = 0u128;
    println!("\n[retrieve keyword k=8]");
    for q in PROBES {
        let t = Instant::now();
        let ex = dataset.retrieve(q, 8);
        let us = t.elapsed().as_micros();
        total_us += us;
        if !ex.is_empty() {
            hits += 1;
        }
        let top: Vec<String> = ex
            .iter()
            .take(3)
            .map(|e| format!("{}({})", e.domain, e.query.chars().take(40).collect::<String>()))
            .collect();
        println!(
            "  {:>7}us  hits={:<2}  {}  →  {}",
            us,
            ex.len(),
            q,
            top.join(" | ")
        );
    }
    println!(
        "[retrieve] hit-rate: {}/{} ({:.0}%) — avg {:?}",
        hits,
        PROBES.len(),
        hits as f64 / PROBES.len() as f64 * 100.0,
        std::time::Duration::from_micros((total_us / PROBES.len() as u128) as u64)
    );

    // ── 4. Embed latency (solo si Ollama responde) ───────────────────
    let base = std::env::var("BYEBUT_EMBED_URL")
        .ok()
        .filter(|u| !u.trim().is_empty())
        .or_else(|| std::env::var("BYEBUT_EMBED_OLLAMA_URL").ok().filter(|u| !u.trim().is_empty()))
        .or_else(|| std::env::var("BYEBUT_LLM_URL").ok().filter(|u| !u.trim().is_empty()))
        .or_else(|| std::env::var("OLLAMA_URL").ok())
        .unwrap_or_else(|| "http://127.0.0.1:8092".into());
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(3))
        .build()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    let ollama_up = client
        .get(format!("{}/api/tags", base))
        .send()
        .await
        .map(|r| r.status().is_success())
        .unwrap_or(false);
    if ollama_up {
        let t = Instant::now();
        let emb = rust_shared_modules::llm::canonical_rag::ollama_embed(
            &base,
            &std::env::var("BYEBUT_EMBED_MODEL").unwrap_or_else(|_| "nomic-embed-text".into()),
            &[PROBES[0].to_string()],
        )
        .await;
        match emb {
            Ok(v) => println!(
                "[embed] nomic-embed-text: 1 texto en {:?} (dim={})",
                t.elapsed(),
                v.first().map(|e| e.len()).unwrap_or(0)
            ),
            Err(e) => println!("[embed] falló: {}", e),
        }
    } else {
        println!("[embed] Ollama no responde en {} — skip", base);
    }

    // ── 5. ContextAgent end-to-end (vía orchestrator real) ───────────
    let orch = SubagentOrchestrator::new_without_predictor();
    let probe = PROBES[0];

    // warm-up: primera llamada carga el dataset cacheado en el static
    let _ = orch
        .execute_for_agent(&task("context", "ContextAgent", probe, &[]), None)
        .await;

    let mut agent_times = Vec::new();
    for _ in 0..5 {
        let r = orch
            .execute_for_agent(&task("context", "ContextAgent", probe, &[]), None)
            .await;
        agent_times.push(r.execution_time_ms);
        assert!(r.success, "ContextAgent failed: {:?}", r.error);
    }
    println!(
        "[ContextAgent] {} ejecuciones: {:?} (min={}ms mediana~{}ms)",
        agent_times.len(),
        agent_times,
        agent_times.iter().min().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"),
        agent_times[agent_times.len() / 2]
    );

    // ── 6. PanelRagAgent fast-path (mismo retrieve, sin LLM) ─────────
    let mut panel_times = Vec::new();
    for _ in 0..3 {
        let r = orch
            .execute_for_agent(
                &task("insight", "InsightsAgent", probe, &[("mode", serde_json::json!("fast"))]),
                None,
            )
            .await;
        panel_times.push(r.execution_time_ms);
        assert!(r.success, "InsightsAgent fast-path failed: {:?}", r.error);
    }
    println!(
        "[PanelRagAgent fast-path] {:?} — mismo retrieval, output sintetizado",
        panel_times
    );

    // ── 7. (Opcional) broker multi-fuente: canónico + web :8087 ──────
    if std::env::args().any(|a| a == "--broker") {
        let t = Instant::now();
        let r = orch
            .execute_for_agent(&task("deep_context", "ContextBrokerAgent", probe, &[]), None)
            .await;
        let wall = t.elapsed();
        println!(
            "[ContextBrokerAgent] success={} agent_ms={} wall={:?}",
            r.success,
            r.execution_time_ms,
            wall
        );
        if let Some(err) = &r.error {
            println!("  error: {}", err);
        }
        if let Some(res) = r.result.as_object() {
            println!(
                "  canonical_examples={} web_findings={} web_sources={} degraded={:?}",
                res["canonical"]["count"],
                res["web"]["findings_count"],
                res["web"]["sources_retrieved"],
                res["web"]["degraded"]
            );
            println!("  timings_ms={}", res["timings_ms"]);
            if let Some(ctx) = res["context"].as_str() {
                println!("  context preview (600 chars):\n{}", &ctx.chars().take(600).collect::<String>());
            }
        }
    }

    // ── 8. (Opcional) generación LLM real para comparar ──────────────
    if with_llm {
        let t = Instant::now();
        let r = orch
            .execute_for_agent(
                &task(
                    "insight",
                    "InsightsAgent",
                    probe,
                    &[("mode", serde_json::json!("llm"))],
                ),
                None,
            )
            .await;
        println!(
            "[PanelRagAgent mode=llm] success={} agent_ms={} wall={:?} error={:?}",
            r.success,
            r.execution_time_ms,
            t.elapsed(),
            r.error
        );
    } else {
        println!("\n[llm] skip — correr con --llm para medir generación Ollama real (minutos en CPU)");
    }
}
