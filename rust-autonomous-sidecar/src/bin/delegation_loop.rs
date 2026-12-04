//! Delegation Loop — motor persistente de delegación end-to-end.
//!
//! Rota misiones REALES por todo el swarm (:8084) y los sidecars,
//! ejercitando cada agente/capability de la aplicación en ciclo
//! infinito. No se detiene: reintenta si el sidecar cae, registra
//! cada resultado en `reports/delegation_loop.jsonl` y stats por
//! misión (count/success/avg_ms) cada N misiones.
//!
//! Solo ejecuta tareas SEGURAS (read-only / análisis / contexto).
//! CodeGenerationAgent, PatchAgent y AutoRepairAgent NO están en la
//! cola — escriben código. Para goals reales (goal_pipeline, que sí
//! genera/parchea) usar `LOOP_GOALS=<archivo.jsonl>` con
//! {"goal": "..."} por línea — opt-in explícito.
//!
//! Uso:
//!   cargo run -p rust-autonomous-sidecar --bin delegation_loop
//! Env:
//!   LOOP_PORT=8084            puerto del autonomous sidecar
//!   LOOP_INTERVAL_MS=3000     pausa entre misiones
//!   LOOP_GOALS=path.jsonl     goals reales vía /api/v1/subagents/goal
//!   LOOP_STATS_EVERY=25       imprimir stats cada N misiones
//!   LOOP_TARGET=<path>        target_path para agentes de análisis

use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::io::Write;
use std::time::Instant;

const DEFAULT_PORT: u16 = 8084;

struct Mission {
    name: &'static str,
    /// Path relativo al sidecar. GET si body es None.
    path: &'static str,
    body: Option<Value>,
}

fn missions(target: &str) -> Vec<Mission> {
    let exec = |name, task_type: &str, parameters: Value| Mission {
        name,
        path: "/api/v1/subagents/execute",
        body: Some(json!({
            "task_type": task_type,
            "parameters": parameters,
        })),
    };
    let agent = |name, agent_name: &str, parameters: Value| Mission {
        name,
        path: "/api/v1/subagents/execute",
        body: Some(json!({
            "agent_name": agent_name,
            "task_type": "delegate",
            "parameters": parameters,
        })),
    };

    vec![
        // ── Plano de contexto (determinista, ~20-40ms) ──────────────
        exec("ctx-blockchain", "context", json!({"query": "blockchain L1 proof of impact", "k": 5})),
        exec("ctx-marketing", "context", json!({"query": "sistema de marketing autonomo", "k": 5})),
        exec("ctx-udlp", "context", json!({"query": "UDLP agesic pdi gateway", "k": 5})),
        exec("ctx-rag", "context", json!({"query": "canonical RAG dataset training", "k": 5})),
        // ── Broker multi-fuente (canónico + web :8087) ──────────────
        exec("broker-blockchain", "deep_context", json!({"query": "blockchain L1 consensus", "k": 4, "learn": false})),
        exec("broker-udlp", "deep_context", json!({"query": "UDLP Uruguay digital legislative", "k": 4, "learn": false})),
        // ── Panel RAG fast-path (síntesis determinista) ─────────────
        agent("panel-insights", "InsightsAgent", json!({"query": "arquitectura del swarm", "mode": "fast"})),
        agent("panel-technology", "TechnologyAgent", json!({"query": "stack rust workspace", "mode": "fast"})),
        agent("panel-market", "MarketAgent", json!({"query": "mercado wellness digital", "mode": "fast"})),
        agent("panel-workflow", "WorkflowAgent", json!({"query": "cuellos de botella del pipeline", "mode": "fast"})),
        agent("panel-creativity", "CreativityAgent", json!({"query": "refactor del orchestrator", "mode": "fast"})),
        // ── Agentes de investigación reales (:8087 → 19 proveedores) ────────
        agent("web-search", "WebSearchAgent", json!({"query": "rust async runtime performance 2026"})),
        agent("doc-search", "DocumentationAgent", json!({"query": "tokio select join", "doc_source": "rust"})),
        // ── Análisis estático / deuda / routing ─────────────────────
        agent("code-analysis", "CodeAnalysisAgent", json!({"target_path": target})),
        agent("debt-scan", "DebtTrackerAgent", json!({"target_path": target})),
        exec("nexus-route", "routing", json!({"query": "route microservice mesh"})),
        exec("prediction-validation", "validate_predictors", json!({"feed_dataset": false})),
        // ── Handoff agent→agent: broker → generador fast ────────────
        {
            let mut m = exec("chain-broker-fast", "deep_context", json!({
                "query": "carbon credits blockchain verification",
                "k": 4,
                "learn": false,
                "chain": [
                    {"agent_name": "ContextBrokerAgent"},
                    {"agent_name": "PredictionsAgent", "context_from_previous": true,
                     "parameters": {"mode": "fast"}}
                ]
            }));
            m.name = "chain-broker-fast";
            m
        },
        // ── Planning + training (sidecar completo) ──────────────────
        agent("planning", "PlanningAgent", json!({"goal": "mejorar el pipeline de contexto", "domain": "rust"})),
        Mission { name: "training-metrics", path: "/api/v1/training/metrics", body: None },
        Mission { name: "gap-analysis", path: "/api/v1/training/gap-analysis", body: None },
        Mission { name: "reload-dataset", path: "/api/v1/subagents/reload-dataset", body: Some(json!({})) },
    ]
}

#[derive(Default)]
struct Stats {
    count: u64,
    ok: u64,
    fail: u64,
    total_ms: u128,
    max_ms: u128,
}

/// AgentCredential VC para el gate agent_vc de :8084 (scope
/// subagents:execute). Loop interno → autonomous-internal con fallback
/// a la genérica dev-tooling.
fn agent_vc() -> Option<String> {
    std::env::var("BYEBUT_AGENT_VC_INTERNAL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .or_else(|| {
            std::env::var("BYEBUT_AGENT_VC")
                .ok()
                .filter(|v| !v.trim().is_empty())
        })
}

#[tokio::main]
async fn main() {
    // Carga .env del crate y del root del monorepo — las credenciales de
    // agente (BYEBUT_AGENT_VC_*) y SIDECAR_API_KEY viven en el raíz.
    // from_path no pisa vars ya exportadas en el shell.
    let _ = dotenvy::from_path(concat!(env!("CARGO_MANIFEST_DIR"), "/.env"));
    let _ = dotenvy::from_path(concat!(env!("CARGO_MANIFEST_DIR"), "/../.env"));

    let port = std::env::var("LOOP_PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(DEFAULT_PORT);
    let base = format!("http://127.0.0.1:{}", port);
    let interval = std::env::var("LOOP_INTERVAL_MS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(3000);
    let stats_every = std::env::var("LOOP_STATS_EVERY")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(25);
    // Target absoluto para agentes que caminan el FS (el exe corre desde
    // Temp — paths relativos resolverían mal).
    let target = std::env::var("LOOP_TARGET").unwrap_or_else(|_| {
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("src")
            .join("subagents")
            .to_string_lossy()
            .to_string()
    });

    // Goals reales opt-in (goal_pipeline escribe código — nunca default).
    let goals_path = std::env::var("LOOP_GOALS").ok();
    let goals: Vec<String> = goals_path
        .as_ref()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .map(|c| {
            c.lines()
                .filter_map(|l| serde_json::from_str::<Value>(l).ok())
                .filter_map(|v| v.get("goal").and_then(|g| g.as_str()).map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let mut goal_idx = 0usize;

    let report_path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("reports")
        .join("delegation_loop.jsonl");
    if let Some(parent) = report_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }

    let queue = missions(&target);
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .build()
        .expect("http client");

    println!("=== DELEGATION LOOP ===");
    println!("sidecar: {} | missions: {} | interval: {}ms", base, queue.len(), interval);
    println!("report: {}", report_path.display());
    if goals.is_empty() {
        println!("goals: none (set LOOP_GOALS for real goal_pipeline runs)");
    } else {
        println!("goals: {} loaded", goals.len());
    }
    println!("Ctrl+C para detener. Persistente — reintenta si el sidecar cae.\n");

    let mut stats: BTreeMap<&'static str, Stats> = BTreeMap::new();
    let mut total: Stats = Stats::default();
    let mut idx = 0usize;
    let mut since_rotation = 0usize;
    let mut consecutive_failures = 0u32;

    loop {
        // Un goal real por rotación completa de misiones (no en cada
        // iteración — los goals tardan minutos y matarían el ejercicio
        // de los 22 agentes read-only).
        let mission = if !goals.is_empty() && since_rotation >= queue.len() {
            since_rotation = 0;
            let g = goals[goal_idx % goals.len()].clone();
            goal_idx += 1;
            Mission {
                name: "goal-pipeline",
                path: "/api/v1/subagents/goal",
                body: Some(json!({ "goal": g })),
            }
        } else {
            since_rotation += 1;
            let m = &queue[idx % queue.len()];
            idx += 1;
            Mission { name: m.name, path: m.path, body: m.body.clone() }
        };

        let t = Instant::now();
        let result = async {
            let mut req = match &mission.body {
                Some(b) => client.post(format!("{}{}", base, mission.path)).json(b),
                None => client.get(format!("{}{}", base, mission.path)),
            };
            if let Some(vc) = agent_vc() {
                req = req.header("x-agent-vc", vc.trim());
            }
            match req.send().await {
                Ok(r) => {
                    let status = r.status().as_u16();
                    let text = r.text().await.unwrap_or_default();
                    (status, text)
                }
                Err(e) => (0u16, format!("request error: {}", e)),
            }
        }
        .await;
        let ms = t.elapsed().as_millis() as u64;

        let (ok, detail) = match result {
            (200..=299, text) => {
                let success = serde_json::from_str::<Value>(&text)
                    .ok()
                    .and_then(|v| v.get("success").and_then(|s| s.as_bool()))
                    .unwrap_or(true); // GETs no tienen "success"
                (success, text.chars().take(160).collect::<String>())
            }
            (code, text) => (false, format!("HTTP {} {}", code, text.chars().take(120).collect::<String>())),
        };

        // Stats
        {
            let s = stats.entry(mission.name).or_default();
            s.count += 1;
            s.total_ms += ms as u128;
            s.max_ms = s.max_ms.max(ms as u128);
            if ok { s.ok += 1 } else { s.fail += 1 }
            total.count += 1;
            total.total_ms += ms as u128;
            if ok { total.ok += 1 } else { total.fail += 1 }
            if ms as u128 > total.max_ms { total.max_ms = ms as u128; }
        }
        consecutive_failures = if ok { 0 } else { consecutive_failures + 1 };

        // Log persistente
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&report_path) {
            let _ = writeln!(
                f,
                "{}",
                json!({
                    "ts": chrono::Utc::now().to_rfc3339(),
                    "mission": mission.name,
                    "path": mission.path,
                    "ok": ok,
                    "ms": ms,
                    "detail": detail,
                })
            );
        }

        let icon = if ok { "OK " } else { "FAIL" };
        println!("[{}] {:<22} {:>6}ms  {}", icon, mission.name, ms, if ok { "" } else { &detail });

        // Sidecar caído: backoff hasta que vuelva (nunca muere el loop).
        if !ok && consecutive_failures >= 3 {
            println!("--- {} fallos consecutivos — sidecar probablemente caído, reintentando cada 10s ---", consecutive_failures);
            loop {
                tokio::time::sleep(std::time::Duration::from_secs(10)).await;
                if let Ok(r) = client.get(format!("{}/health", base)).send().await {
                    if r.status().is_success() {
                        println!("--- sidecar de vuelta ---");
                        break;
                    }
                }
            }
            consecutive_failures = 0;
        }

        // Stats agregadas periódicas
        if total.count.is_multiple_of(stats_every) {
            println!("\n=== STATS ({} misiones, {:.1}% ok, avg {}ms) ===",
                total.count,
                total.ok as f64 / total.count.max(1) as f64 * 100.0,
                (total.total_ms / total.count.max(1) as u128) as u64);
            for (name, s) in &stats {
                println!("  {:<22} n={:<4} ok={:<4} fail={:<3} avg={:>6}ms max={:>6}ms",
                    name, s.count, s.ok, s.fail,
                    (s.total_ms / s.count.max(1) as u128) as u64, s.max_ms);
            }
            println!();
        }

        tokio::time::sleep(std::time::Duration::from_millis(interval)).await;
    }
}
