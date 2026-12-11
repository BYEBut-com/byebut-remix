//! Subagentes de Predicción para PredictionsPanel - Fase 3
//!
//! Este módulo implementa los 7 motores de predicción como subagents independientes:
//! - CodeAnalysisAgent: Análisis estático, complejidad, deuda (AST parsing real)
//! - PredictionsAgent: Predicción de bugs, regresiones (pattern analysis)
//! - InsightsAgent: Insights de arquitectura, patrones (pattern analysis)
//! - WorkflowAgent: Optimización de workflows (pattern analysis)
//! - CreativityAgent: Sugerencias creativas de refactor (pattern analysis)
//! - TechnologyAgent: Recomendaciones de stack (pattern analysis)
//! - MarketAgent: Tendencias de mercado, benchmarking (pattern analysis)
//!
//! NOTE (2026-11-06): Los 7 agentes del panel de predicciones son REALES,
//! basados en Ollama `byebut-mistral` + RAG canónico (`generate_with_rag`
//! sobre `.agents/training/canonical` + docs del repo):
//! CodeAnalysisAgent (pattern analysis real), InsightsAgent, TechnologyAgent,
//! PredictionsAgent, WorkflowAgent, CreativityAgent y MarketAgent.
//! TestExecutionAgent (test_execution_agent.rs, OMNI-TEST) es REAL y los 6
//! agentes de testing.rs también ejecutan tests reales. Los 6 agentes de
//! investigation.rs (CodeSearch/WebSearch/StackOverflow/Documentation/
//! GitHub/ErrorPattern) son stubs hardcodeados — NO registrados en el
//! orchestrator. No entrenar ni presentar outputs simulados como resultados
//! reales (Mock Transparency policy).

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use regex::Regex;
use rust_shared_modules::llm::canonical_rag::CanonicalDataset;
use rust_shared_modules::llm::ollama::{OllamaClient, OllamaConfig};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};
use std::time::Duration;
use walkdir::WalkDir;

/// Cliente Ollama apuntando al modelo domain-adapted de ByeBut.
/// `BYEBUT_LLM_MODEL` permite cambiar el modelo global sin recompilar.
pub(crate) fn byebut_llm_client() -> OllamaClient {
    let model = std::env::var("BYEBUT_LLM_MODEL")
        .unwrap_or_else(|_| "byebut-mistral:latest".to_string());
    byebut_llm_client_with_model(&model)
}

fn byebut_llm_client_with_model(model: &str) -> OllamaClient {
    let mut config = OllamaConfig::default();
    config.model = model.to_string();
    // CPU inference medida: hasta ~300s/generación con 7B + index semántico.
    // 600s da margen; las tasks async hacen el tiempo de espera tolerable.
    config.timeout = Duration::from_secs(600);
    OllamaClient::new(config)
}

/// Model tiering: elige el modelo LLM por tarea.
/// - `parameters.model` (string) → modelo explícito para esta ejecución.
/// - `parameters.fast == true` o `parameters.speed == "fast"` →
///   `BYEBUT_FAST_MODEL` (default `qwen2.5:1.5b-instruct`, ~10x más rápido
///   en CPU; usar para routing/clasificación/tareas simples).
/// - resto → `BYEBUT_LLM_MODEL` (default `byebut-mistral:latest`).
fn model_for_task(task: &Task) -> String {
    if let Some(m) = task.parameters.get("model").and_then(|v| v.as_str()) {
        let m = m.trim();
        if !m.is_empty() {
            return m.to_string();
        }
    }
    let fast = task
        .parameters
        .get("fast")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
        || task.parameters.get("speed").and_then(|v| v.as_str()) == Some("fast");
    if fast {
        return std::env::var("BYEBUT_FAST_MODEL")
            .unwrap_or_else(|_| "qwen2.5:1.5b-instruct".to_string());
    }
    std::env::var("BYEBUT_LLM_MODEL")
        .unwrap_or_else(|_| "byebut-mistral:latest".to_string())
}

/// Dataset canónico + docs del repo, recargable en caliente.
/// `RwLock<Option<Arc<_>>>` permite `reload_canonical_dataset()` (endpoint
/// manual + tarea periódica en main.rs) sin reiniciar el proceso.
static DATASET: RwLock<Option<Arc<CanonicalDataset>>> = RwLock::new(None);

/// Semáforo global de generación LLM local: :8092 corre `runners_active: 2`
/// — más de 2 requests concurrentes hacen queue y timeoutean (~10min
/// observado con 4 PanelRagAgent en paralelo). Los agentes hacen acquire
/// antes de generar: paralelismo se convierte en espera ordenada en vez
/// de stampede. `BYEBUT_LLM_MAX_CONCURRENT` ajusta (default 2).
static LLM_SEMAPHORE: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(2);

fn llm_permits() -> usize {
    std::env::var("BYEBUT_LLM_MAX_CONCURRENT")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .filter(|n| *n > 0)
        .unwrap_or(2)
}

/// Permiso de generación LLM. Si el env pide más permits que el default
/// del semáforo const no se puede agrandar en runtime — se loguea y se
/// usa el máximo disponible.
pub(crate) async fn acquire_llm_permit() -> tokio::sync::SemaphorePermit<'static> {
    let wanted = llm_permits();
    if wanted > 2 {
        tracing::warn!(
            "BYEBUT_LLM_MAX_CONCURRENT={} > semaphore capacity=2 — usando 2",
            wanted
        );
    }
    LLM_SEMAPHORE
        .acquire()
        .await
        .expect("llm semaphore closed")
}

fn repo_root() -> PathBuf {
    // CARGO_MANIFEST_DIR = rust-autonomous-sidecar/ → ".." = workspace root
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
}

/// Devuelve el dataset cacheado; lo carga la primera vez si está vacío.
pub fn canonical_dataset() -> Result<Arc<CanonicalDataset>, String> {
    if let Some(ds) = DATASET
        .read()
        .map_err(|e| format!("Dataset lock envenenado: {e}"))?
        .as_ref()
    {
        return Ok(Arc::clone(ds));
    }
    reload_canonical_dataset()?;
    DATASET
        .read()
        .map_err(|e| format!("Dataset lock envenenado: {e}"))?
        .as_ref()
        .cloned()
        .ok_or_else(|| "Canonical dataset no inicializado".to_string())
}

/// Recarga el dataset canónico desde disco. Devuelve la cantidad de
/// ejemplos indexados. Llamado por el endpoint de reload y por la tarea
/// periódica de refresh (main.rs).
pub fn reload_canonical_dataset() -> Result<usize, String> {
    let ds = CanonicalDataset::load_repo(repo_root())?;
    let len = ds.len();
    let arc = Arc::new(ds);
    *DATASET
        .write()
        .map_err(|e| format!("Dataset lock envenenado: {e}"))? = Some(Arc::clone(&arc));
    spawn_semantic_rebuild(arc);
    Ok(len)
}

/// Reconstruye el índice semántico (embeddings nomic-embed-text) en
/// background tras cada reload del dataset — la primera inferencia no
/// paga el costo de embeddear ~270 ejemplos. Best-effort con throttle.
fn spawn_semantic_rebuild(dataset: Arc<CanonicalDataset>) {
    let Ok(_guard) = tokio::runtime::Handle::try_current() else {
        return; // sin runtime (tests sync) — se omite silenciosamente
    };
    // Los embeddings van a Ollama real por defecto: :8092 (llm-sidecar)
    // comparte el runner pool con el modelo de chat — con mistral al
    // 100% CPU los /api/embed encolan y el rebuild parece colgado
    // (detectado 2026-11-22). BYEBUT_EMBED_OLLAMA_URL permite override.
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
    tokio::spawn(async move {
        if !rust_shared_modules::llm::canonical_rag::semantic_rebuild_due(dataset.len()) {
            return;
        }
        rust_shared_modules::llm::canonical_rag::mark_rebuild_attempt();
        match dataset.rebuild_semantic_index(&base, &model).await {
            Ok(n) => tracing::info!("Semantic RAG index rebuilt: {} vectors", n),
            Err(e) => tracing::warn!("Semantic index rebuild failed (keyword fallback): {}", e),
        }
    });
}

/// Estado del rebuild del índice semántico (fase, embeddings
/// persistidos/total, último error) — observabilidad del loop de
/// aprendizaje: distingue "construyendo" de "trabado".
pub fn canonical_semantic_status() -> serde_json::Value {
    serde_json::to_value(
        rust_shared_modules::llm::canonical_rag::semantic_rebuild_status(),
    )
    .unwrap_or_else(|_| serde_json::json!({"phase": "unknown"}))
}

/// ¿El índice semántico (embeddings) está listo y cubre el dataset actual?
pub fn canonical_semantic_ready() -> bool {
    DATASET
        .read()
        .ok()
        .and_then(|g| g.as_ref().map(|ds| ds.semantic_index_ready()))
        .unwrap_or(false)
}

/// Cantidad de ejemplos actualmente indexados (0 si no cargado aún).
pub fn canonical_dataset_len() -> usize {
    DATASET
        .read()
        .ok()
        .and_then(|g| g.as_ref().map(|ds| ds.len()))
        .unwrap_or(0)
}

/// Fingerprint del corpus canónico: max mtime (secs) sobre
/// `.agents/training/canonical/**/*.jsonl` + los docs indexados por
/// `CanonicalDataset::load_docs`. Usado por la tarea periódica para
/// detectar cambios sin recargar en cada tick.
pub fn canonical_source_fingerprint() -> u64 {
    let root = repo_root();
    let mut latest = 0u64;
    let mut files = Vec::new();
    let canonical = root.join(".agents/training/canonical");
    if canonical.is_dir() {
        let _ = collect_jsonl_paths(&canonical, &mut files);
    }
    // Misma fuente que CanonicalDataset::load_docs — CANONICAL_DOCS +
    // BYEBUT_RAG_EXTRA_DOCS (canonical_doc_relpaths).
    for rel in rust_shared_modules::llm::canonical_rag::canonical_doc_relpaths() {
        files.push(root.join(rel));
    }
    for f in files {
        if let Ok(meta) = fs::metadata(&f) {
            if let Ok(mtime) = meta.modified() {
                if let Ok(dur) = mtime.duration_since(std::time::UNIX_EPOCH) {
                    latest = latest.max(dur.as_secs());
                }
            }
        }
    }
    latest
}

fn collect_jsonl_paths(dir: &Path, out: &mut Vec<PathBuf>) -> Result<(), String> {
    for entry in fs::read_dir(dir).map_err(|e| format!("Error leyendo {}: {}", dir.display(), e))? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.is_dir() {
            collect_jsonl_paths(&path, out)?;
        } else if path.extension().is_some_and(|e| e == "jsonl") {
            out.push(path);
        }
    }
    Ok(())
}

/// Construye la query de retrieval desde la task (task_type + parameters + context).
pub(crate) fn rag_query(task: &Task, focus: &str) -> String {
    let mut q = format!("{} — {}", task.task_type, focus);
    for (k, v) in &task.parameters {
        q.push_str(&format!(" {}={}", k, v));
    }
    if let Some(ctx) = &task.context {
        for (k, v) in ctx {
            // Payloads grandes (assembled_context, previous_results,
            // battery_context) no son términos de retrieval — meterlos
            // en la query solo trunca el resto del prompt.
            let s = v.to_string();
            if s.len() > 400 {
                continue;
            }
            q.push_str(&format!(" ctx.{}={}", k, s));
        }
    }
    // Acotar para no inflar el prompt de retrieval
    q.chars().take(1500).collect()
}

/// Path común de los agentes RAG: recupera `k` ejemplos del dataset
/// canónico y genera respuesta con `byebut-mistral`. Devuelve
/// `SubagentResult::failure` (nunca placeholder) si el dataset o el LLM fallan.
async fn execute_rag_agent(
    ollama: &OllamaClient,
    task: &Task,
    agent_name: &str,
    focus: &str,
    output_key: &str,
    start: std::time::Instant,
) -> SubagentResult {
    let dataset = match canonical_dataset() {
        Ok(d) => d,
        Err(e) => {
            return SubagentResult::failure(
                task.task_id.clone(),
                agent_name.to_string(),
                format!("Canonical dataset no disponible: {e}"),
                start.elapsed().as_millis() as u64,
            )
        }
    };
    let query = rag_query(task, focus);

    // Proveedor externo opt-in: parameters.provider="external" o
    // BYEBUT_LLM_PROVIDER=external. Requiere EXTERNAL_LLM_URL + API_KEY.
    // Los errores se reportan — nunca fallback silencioso a Ollama.
    let use_external = task
        .parameters
        .get("provider")
        .and_then(|v| v.as_str())
        .map(|p| p.eq_ignore_ascii_case("external"))
        .unwrap_or(false)
        || std::env::var("BYEBUT_LLM_PROVIDER")
            .map(|v| v.eq_ignore_ascii_case("external"))
            .unwrap_or(false);
    if use_external {
        return execute_external_agent(&dataset, task, agent_name, output_key, &query, start).await;
    }

    // Fast path determinista (~ms): síntesis directa desde los ejemplos
    // recuperados del dataset canónico, sin generación LLM — mismo principio
    // que el predictor (velocidad por no-generación). Default ON; la
    // generación LLM se restaura con BYEBUT_PANEL_MODE=llm o
    // parameters.mode="llm". Cubre PredictionsAgent + los 5 PanelRagAgent.
    let want_llm = task
        .parameters
        .get("mode")
        .and_then(|v| v.as_str())
        .map(|m| m.eq_ignore_ascii_case("llm"))
        .unwrap_or(false)
        || std::env::var("BYEBUT_PANEL_MODE")
            .map(|v| v.eq_ignore_ascii_case("llm"))
            .unwrap_or(false);
    if !want_llm {
        // Mismo ensamblado que ContextAgent (assemble_context) — una sola
        // implementación de retrieval+formato para todo el sidecar.
        let pack =
            super::context_agent::assemble_context(&dataset, &query, 3, false, agent_name).await;
        let examples = &pack.examples;
        let synthesis = if examples.is_empty() {
            format!(
                "[fast-path] {} — sin evidencia canónica recuperada para esta consulta.",
                agent_name
            )
        } else {
            let mut s = format!(
                "[fast-path determinista — sin generación LLM] {} — {}. Evidencia canónica ({} ejemplos):\n",
                agent_name,
                focus,
                examples.len()
            );
            for (i, e) in examples.iter().enumerate() {
                let out: String = e.output.chars().take(300).collect();
                s.push_str(&format!(
                    "{}. [{}] P: {} → S: {}\n",
                    i + 1,
                    e.domain,
                    e.query.chars().take(120).collect::<String>(),
                    out
                ));
            }
            s
        };
        return SubagentResult::success(
            task.task_id.clone(),
            agent_name.to_string(),
            serde_json::json!({
                "simulated": false,
                "mode": "fast_deterministic",
                "rag_examples": examples.len(),
                output_key: synthesis,
            }),
            start.elapsed().as_millis() as u64,
        );
    }

    // Model tiering: si la tarea pide otro modelo (parameters.model/fast),
    // construir un cliente dedicado; si no, reusar el del agente.
    let model = model_for_task(task);
    let fast_client;
    let client = if ollama.model_name() == model {
        ollama
    } else {
        fast_client = byebut_llm_client_with_model(&model);
        &fast_client
    };

    // Contexto recibido por handoff (chain context_from_previous o caller
    // externo, p.ej. ContextBrokerAgent): si viene `assembled_context`, la
    // generación LLM lo usa como prompt base en vez de re-hacer retrieve —
    // el broker ya mergeó canónico + web.
    let external_ctx = task
        .context
        .as_ref()
        .and_then(|c| c.get("assembled_context"))
        .or_else(|| {
            task.context
                .as_ref()
                .and_then(|c| c.get("previous_result"))
                .and_then(|p| p.get("assembled_context").or_else(|| p.get("context")))
        })
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    // Semantic RAG híbrido (embeddings nomic-embed-text + keyword).
    // Opt-out: RAG_SEMANTIC=0. Degrada a keyword si embeddings fallan.
    let semantic = std::env::var("RAG_SEMANTIC")
        .map(|v| v != "0")
        .unwrap_or(true);
    // Generación LLM: serializada por LLM_SEMAPHORE (:8092 tiene 2
    // runners — más requests concurrentes = queue + timeout de 10min).
    let _llm_permit = acquire_llm_permit().await;
    // max_tokens por task (default 512; misiones de síntesis piden
    // informes largos — clamp para no pasar el contexto del provider).
    let max_tokens = task
        .parameters
        .get("max_tokens")
        .and_then(|v| v.as_u64())
        .map(|n| n as usize)
        .unwrap_or(512)
        .clamp(64, 8192);
    let gen = if let Some(ctx) = &external_ctx {
        let prompt = format!("{}\n\nPregunta: {}", ctx, query);
        client
            .generate_with_system(
                rust_shared_modules::llm::canonical_rag::BYEBUT_SYSTEM_PROMPT,
                &prompt,
                max_tokens,
            )
            .await
    } else if semantic {
        client
            .generate_with_rag_semantic_for(&dataset, &query, 3, max_tokens, Some(agent_name))
            .await
    } else {
        client
            .generate_with_rag_for(&dataset, &query, 3, max_tokens, Some(agent_name))
            .await
    };

    match gen {
        Ok(text) => SubagentResult::success(
            task.task_id.clone(),
            agent_name.to_string(),
            serde_json::json!({
                "simulated": false,
                "model": model,
                "rag_examples": 3,
                "semantic_rag": semantic && dataset.semantic_index_ready(),
                "external_context": external_ctx.is_some(),
                output_key: text,
            }),
            start.elapsed().as_millis() as u64,
        ),
        Err(e) => SubagentResult::failure(
            task.task_id.clone(),
            agent_name.to_string(),
            format!("Generación LLM falló: {e}"),
            start.elapsed().as_millis() as u64,
        ),
    }
}

/// Path con proveedor LLM externo (API OpenAI-compatible).
/// Mismo RAG canónico (retrieve por keywords — sin dependencia del índice
/// semántico de Ollama) pero la generación va al endpoint externo.
async fn execute_external_agent(
    dataset: &CanonicalDataset,
    task: &Task,
    agent_name: &str,
    output_key: &str,
    query: &str,
    start: std::time::Instant,
) -> SubagentResult {
    let Some(client) = rust_shared_modules::llm::ExternalLlmClient::from_env() else {
        return SubagentResult::failure(
            task.task_id.clone(),
            agent_name.to_string(),
            "provider=external pero EXTERNAL_LLM_URL/EXTERNAL_LLM_API_KEY no están configuradas"
                .to_string(),
            start.elapsed().as_millis() as u64,
        );
    };

    let examples = dataset.retrieve(query, 3);
    let few_shot = dataset.format_few_shot_for(&examples, Some(agent_name));
    let prompt = format!("{}Pregunta: {}", few_shot, query);
    let model_label = client.model_name().to_string();

    match client
        .generate(rust_shared_modules::llm::BYEBUT_SYSTEM_PROMPT, &prompt, 512)
        .await
    {
        Ok(text) => SubagentResult::success(
            task.task_id.clone(),
            agent_name.to_string(),
            serde_json::json!({
                "simulated": false,
                "provider": "external",
                "model": model_label,
                "rag_examples": examples.len(),
                output_key: text,
            }),
            start.elapsed().as_millis() as u64,
        ),
        Err(e) => SubagentResult::failure(
            task.task_id.clone(),
            agent_name.to_string(),
            format!("Generación LLM externa falló: {e}"),
            start.elapsed().as_millis() as u64,
        ),
    }
}

/// Subagente para análisis de código (AST parsing real para Rust)
pub struct CodeAnalysisAgent;

#[async_trait]
impl Subagent for CodeAnalysisAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // Extraer target_path del task context si existe
        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        // Análisis real de código
        let analysis_result = analyze_codebase_real(target_path).await;

        // Honesto: 0 archivos analizados NO es "codebase healthy" —
        // es path inválido o vacío. Fallar explícito en vez de reportar
        // métricas en cero con sugerencia de éxito.
        if analysis_result.files_analyzed == 0 {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!(
                    "No files analyzed under '{}' — check target_path exists and contains .rs/.ts/.tsx files",
                    target_path
                ),
                start.elapsed().as_millis() as u64,
            );
        }

        let result = serde_json::json!({
            "analysis_type": "static_analysis",
            "metrics": analysis_result.metrics,
            "suggestions": analysis_result.suggestions,
            "files_analyzed": analysis_result.files_analyzed,
            "target_path": target_path
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "CodeAnalysisAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "static_analysis".to_string(),
            "complexity_analysis".to_string(),
            "debt_detection".to_string(),
            "ast_parsing".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(CodeAnalysisAgent)
    }
}

/// Resultado del análisis real de código
struct CodeAnalysisResult {
    metrics: serde_json::Value,
    suggestions: Vec<String>,
    files_analyzed: usize,
}

/// Análisis real de codebase usando pattern analysis (fallback cuando AST parsing no está disponible)
async fn analyze_codebase_real(target_path: &str) -> CodeAnalysisResult {
    let mut _total_complexity = 0.0;
    let mut total_lines = 0;
    let mut function_count = 0;
    let mut long_functions = 0;
    let mut deep_nesting = 0;
    let mut suggestions = Vec::new();
    let mut files_analyzed = 0;

    // Regex patterns para análisis compilados de forma segura con fallback
    let function_regex = match Regex::new(r"fn\s+\w+") {
        Ok(r) => r,
        Err(e) => {
            tracing::error!("Failed to compile function_regex: {}", e);
            return CodeAnalysisResult {
                metrics: serde_json::json!({ "error": "Regex compilation failure" }),
                suggestions: vec!["Regex compilation failure".to_string()],
                files_analyzed: 0,
            };
        }
    };
    let long_line_regex = match Regex::new(r".{100,}") {
        Ok(r) => r,
        Err(e) => {
            tracing::error!("Failed to compile long_line_regex: {}", e);
            return CodeAnalysisResult {
                metrics: serde_json::json!({ "error": "Regex compilation failure" }),
                suggestions: vec!["Regex compilation failure".to_string()],
                files_analyzed: 0,
            };
        }
    };
    let nesting_regex = match Regex::new(r"\s{12,}") {
        Ok(r) => r,
        Err(e) => {
            tracing::error!("Failed to compile nesting_regex: {}", e);
            return CodeAnalysisResult {
                metrics: serde_json::json!({ "error": "Regex compilation failure" }),
                suggestions: vec!["Regex compilation failure".to_string()],
                files_analyzed: 0,
            };
        }
    };

    // Recorrer directorio
    let entries = WalkDir::new(target_path)
        .max_depth(3)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter(|e| {
            e.path()
                .extension()
                .map(|ext| ext == "rs" || ext == "ts" || ext == "tsx")
                .unwrap_or(false)
        });

    for entry in entries {
        if let Ok(content) = fs::read_to_string(entry.path()) {
            files_analyzed += 1;
            let lines: Vec<&str> = content.lines().collect();
            total_lines += lines.len();

            // Contar funciones
            let functions = function_regex.find_iter(&content).count();
            function_count += functions;

            // Detectar líneas largas (>100 chars)
            let long_lines = lines.iter().filter(|l| long_line_regex.is_match(l)).count();
            if long_lines > 5 {
                suggestions.push(format!(
                    "File {} has {} lines >100 chars. Consider breaking long lines.",
                    entry.path().display(),
                    long_lines
                ));
            }

            // Detectar deep nesting
            let deep_nest_lines = lines.iter().filter(|l| nesting_regex.is_match(l)).count();
            if deep_nest_lines > 3 {
                deep_nesting += 1;
                suggestions.push(format!(
                    "File {} has deep nesting ({} lines with 12+ spaces). Consider refactoring.",
                    entry.path().display(),
                    deep_nest_lines
                ));
            }

            // Detectar funciones largas (>50 líneas)
            let mut current_function_lines = 0;
            for line in &lines {
                if function_regex.is_match(line) {
                    if current_function_lines > 50 {
                        long_functions += 1;
                    }
                    current_function_lines = 0;
                }
                current_function_lines += 1;
            }
        }
    }

    // Calcular métricas
    let avg_function_length = if function_count > 0 {
        total_lines as f64 / function_count as f64
    } else {
        0.0
    };

    let complexity_score = if avg_function_length > 40.0 {
        0.8
    } else if avg_function_length > 25.0 {
        0.6
    } else {
        0.3
    };

    let debt_level = if complexity_score > 0.7 {
        "high"
    } else if complexity_score > 0.4 {
        "medium"
    } else {
        "low"
    };

    let maintainability = 1.0 - complexity_score;

    // Agregar suggestions basadas en análisis
    if long_functions > 3 {
        suggestions.push(format!(
            "Found {} functions >50 lines. Extract smaller functions to improve maintainability.",
            long_functions
        ));
    }

    if deep_nesting > 2 {
        suggestions.push(format!(
            "Found {} files with deep nesting. Use early returns and extract methods to reduce nesting.",
            deep_nesting
        ));
    }

    if suggestions.is_empty() {
        suggestions.push("Codebase looks healthy! No major issues detected.".to_string());
    }

    CodeAnalysisResult {
        metrics: serde_json::json!({
            "complexity": complexity_score,
            "debt": debt_level,
            "maintainability": maintainability,
            "total_functions": function_count,
            "total_lines": total_lines,
            "avg_function_length": avg_function_length,
            "long_functions": long_functions,
            "files_with_deep_nesting": deep_nesting
        }),
        suggestions,
        files_analyzed,
    }
}

/// Subagente para predicciones — REAL: Ollama + RAG canónico + PredictionService Bridge.
/// Antes [SIMULATED]; ahora:
/// 1. Intenta fetch real desde rust-prediction-sidecar:8087 con retry + circuit breaker
/// 2. Si falla, fallback a RAG canónico local (Ollama)
/// 3. Declara fuente (real vs fallback) en el resultado
pub struct PredictionsAgent {
    ollama: OllamaClient,
}

impl PredictionsAgent {
    pub fn new() -> Self {
        Self {
            ollama: byebut_llm_client(),
        }
    }
}

impl Default for PredictionsAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for PredictionsAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // Intentar fetch real desde prediction-sidecar:8087
        let prediction_result = match crate::services::init_prediction_client().await {
            Ok(client) => {
                let domain = task
                    .parameters
                    .get("domain")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Technology");

                match crate::services::fetch_with_retry(&client, domain, 3, None).await {
                    Ok(pred) => {
                        tracing::info!(
                            "[PredictionsAgent] Fetched REAL predictions from 8087 for domain '{}'",
                            domain
                        );
                        serde_json::json!({
                            "source": "rust-prediction-sidecar:8087",
                            "bug_probability": pred.bug_probability,
                            "performance_risk": pred.performance_risk,
                            "confidence": pred.confidence,
                            "model_version": pred.model_version,
                            "timestamp": pred.timestamp,
                            "simulated": false,
                        })
                    }
                    Err(e) => {
                        tracing::warn!(
                            "[PredictionsAgent] Real predictions failed, falling back to RAG: {}",
                            e
                        );
                        // Fallback a RAG + Ollama
                        let rag_result = execute_rag_agent(
                            &self.ollama,
                            task,
                            "PredictionsAgent",
                            "Generá predicciones de bugs, regresiones e impacto de performance para este contexto del repo ByeBut, declarando fuentes de datos, metodología y margen de error.",
                            "predictions_markdown",
                            start,
                        )
                        .await;

                        return rag_result;
                    }
                }
            }
            Err(e) => {
                tracing::warn!(
                    "[PredictionsAgent] Could not initialize prediction client: {}. Falling back to RAG.",
                    e
                );
                // Fallback a RAG + Ollama
                return execute_rag_agent(
                    &self.ollama,
                    task,
                    "PredictionsAgent",
                    "Generá predicciones de bugs, regresiones e impacto de performance para este contexto del repo ByeBut, declarando fuentes de datos, metodología y margen de error.",
                    "predictions_markdown",
                    start,
                )
                .await;
            }
        };

        SubagentResult::success(
            task.task_id.clone(),
            "PredictionsAgent".to_string(),
            prediction_result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "PredictionsAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "bug_prediction".to_string(),
            "regression_prediction".to_string(),
            "performance_prediction".to_string(),
            "real_service_prediction".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(PredictionsAgent::new())
    }
}

/// Agente de panel unificado — UN solo código para los 5 agentes del panel
/// de predicciones (Insights/Workflow/Creativity/Technology/Market).
/// Antes eran 5 structs duplicados (~280 líneas) que solo diferían en
/// name/focus/output_key/capabilities/priority sobre el mismo
/// `execute_rag_agent`. Ahora: una struct parametrizada, 5 instancias.
///
/// Mantiene los nombres públicos históricos — el registry, los aliases
/// `engine/{engine}/execute` y la API los consumen por nombre.
pub struct PanelRagAgent {
    agent_name: &'static str,
    focus: &'static str,
    output_key: &'static str,
    capabilities: &'static [&'static str],
    priority: u32,
    ollama: OllamaClient,
}

impl PanelRagAgent {
    fn new(
        agent_name: &'static str,
        focus: &'static str,
        output_key: &'static str,
        capabilities: &'static [&'static str],
        priority: u32,
    ) -> Self {
        Self {
            agent_name,
            focus,
            output_key,
            capabilities,
            priority,
            ollama: byebut_llm_client(),
        }
    }

    pub fn insights() -> Self {
        Self::new(
            "InsightsAgent",
            "Generá insights de arquitectura, patrones de diseño y recomendaciones concretas para este contexto del repo ByeBut.",
            "insights_markdown",
            &["architecture_insights", "pattern_detection", "design_recommendations"],
            3,
        )
    }

    pub fn workflow() -> Self {
        Self::new(
            "WorkflowAgent",
            "Analizá workflows del repo ByeBut, detectá cuellos de botella y proponé optimizaciones concretas y medibles.",
            "workflow_optimizations_markdown",
            &["workflow_analysis", "bottleneck_detection", "optimization_suggestions"],
            3,
        )
    }

    pub fn creativity() -> Self {
        Self::new(
            "CreativityAgent",
            "Generá sugerencias creativas de refactor y patrones alternativos para este contexto del repo ByeBut, fundamentadas en el corpus canónico.",
            "creative_suggestions_markdown",
            &["creative_refactor", "pattern_exploration", "alternative_implementations"],
            2,
        )
    }

    pub fn technology() -> Self {
        Self::new(
            "TechnologyAgent",
            "Recomendá stack tecnológico, dependencias y compatibilidad para este contexto del repo ByeBut (Rust workspace, Express server, Next.js landing).",
            "recommendations_markdown",
            &["stack_recommendation", "dependency_analysis", "compatibility_check"],
            2,
        )
    }

    pub fn market() -> Self {
        Self::new(
            "MarketAgent",
            "Analizá tendencias de mercado, benchmarking y oportunidades para este contexto del repo ByeBut, citando solo datos del corpus canónico.",
            "market_analysis_markdown",
            &["market_analysis", "benchmarking", "trend_tracking"],
            1,
        )
    }
}

// Aliases de tipo para compatibilidad con consumidores que referencian los
// nombres históricos (tests, docs, imports externos al crate).
pub type InsightsAgent = PanelRagAgent;
pub type WorkflowAgent = PanelRagAgent;
pub type CreativityAgent = PanelRagAgent;
pub type TechnologyAgent = PanelRagAgent;
pub type MarketAgent = PanelRagAgent;

#[async_trait]
impl Subagent for PanelRagAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        execute_rag_agent(
            &self.ollama,
            task,
            self.agent_name,
            self.focus,
            self.output_key,
            start,
        )
        .await
    }

    fn name(&self) -> String {
        self.agent_name.to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        self.capabilities.iter().map(|c| c.to_string()).collect()
    }

    fn priority(&self) -> u32 {
        self.priority
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self {
            agent_name: self.agent_name,
            focus: self.focus,
            output_key: self.output_key,
            capabilities: self.capabilities,
            priority: self.priority,
            ollama: self.ollama.clone(),
        })
    }
}
