//! Interpretation Layer — el predictor razona sobre la evidencia recolectada.
//!
//! Pipeline de dos pasadas sobre Ollama (byebut-mistral por defecto):
//! 1. Synthesis: interpreta los hallazgos web + conocimiento interno canónico.
//! 2. Self-critique: el modelo evalúa la coherencia lógica de su propia
//!    interpretación, detecta supuestos débiles y propone mejoras.
//!
//! El conocimiento interno se recupera del dataset canónico de ByeBut
//! (`.agents/training/canonical`) por keyword overlap — el "aprendizaje
//! acumulado" del sistema enriquece cada interpretación.
//!
//! Degradación honesta: si Ollama no responde, devuelve `degraded` con la
//! razón — nunca inventa una interpretación.

use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

use super::validation::DataSource;

#[derive(Debug, Clone, Serialize)]
pub struct InterpretationResult {
    pub synthesis: String,
    pub self_critique: String,
    pub internal_context_used: bool,
    pub internal_examples_count: usize,
    pub model: String,
    /// Some(reason) si la interpretación no pudo generarse (p.ej. Ollama down)
    pub degraded: Option<String>,
}

struct OllamaConfig {
    base_url: String,
    model: String,
    timeout_secs: u64,
    max_tokens: usize,
}

impl Default for OllamaConfig {
    fn default() -> Self {
        Self {
            base_url: std::env::var("BYEBUT_OLLAMA_URL")
                .unwrap_or_else(|_| "http://localhost:11434".to_string())
                .trim_end_matches('/')
                .to_string(),
            model: std::env::var("BYEBUT_OLLAMA_MODEL")
                .unwrap_or_else(|_| "byebut-mistral:latest".to_string()),
            timeout_secs: std::env::var("BYEBUT_OLLAMA_TIMEOUT")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(420),
            max_tokens: std::env::var("BYEBUT_MAX_TOKENS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(800),
        }
    }
}

const SYSTEM_PROMPT: &str = "Sos el motor de interpretación del Prediction Engine de ByeBut. Recibís evidencia web real (titulares, métricas, papers, posts) junto con conocimiento interno acumulado del proyecto. Tu trabajo:\n\n1. Sintetizar los hallazgos en una respuesta clara y accionable.\n2. Declarar explícitamente qué es dato verificado vs inferencia tuya.\n3. Nunca inventar cifras que no estén en la evidencia.\n4. Ser conciso, técnico y honesto sobre incertidumbre.\n\nRespondé en español.";

const CRITIQUE_PROMPT: &str = "Ahora actuá como revisor crítico. Evaluá la interpretación anterior:\n- ¿Es coherente con la evidencia provista?\n- ¿Qué supuestos son débiles o no están soportados?\n- ¿Qué mejoraría la respuesta?\n- ¿Hay contradicciones entre fuentes?\n\nRespondé con: COHERENCIA (alta/media/baja), SUPUESTOS_DEBILES, MEJORAS, CONTRADICCIONES.";

/// Punto de entrada: interpreta las fuentes para una query.
pub async fn interpret(query: &str, sources: &[DataSource]) -> InterpretationResult {
    let config = OllamaConfig::default();
    let internal = load_internal_context(query);

    // Sin evidencia ni conocimiento interno no hay nada que interpretar
    if sources.is_empty() && internal.is_empty() {
        return InterpretationResult {
            synthesis: String::new(),
            self_critique: String::new(),
            internal_context_used: false,
            internal_examples_count: 0,
            model: config.model.clone(),
            degraded: Some("no evidence and no internal context available".to_string()),
        };
    }

    let findings_text = format_findings(sources);
    let evidence_block = if findings_text.is_empty() {
        "(sin evidencia web — solo conocimiento interno)".to_string()
    } else {
        findings_text
    };

    let mut prompt = format!(
        "Consulta del usuario: {}\n\nEVIDENCIA WEB RECOLECTADA:\n{}\n",
        query, evidence_block
    );
    if !internal.is_empty() {
        prompt.push_str(&format!(
            "\nCONOCIMIENTO INTERNO BYEBUT (ejemplos relevantes del dataset canónico):\n{}\n",
            internal
        ));
    }
    prompt.push_str(
        "\nSintetizá: hallazgos clave, qué significan para la consulta, nivel de confianza, y recomendaciones concretas.",
    );

    let synthesis = match ollama_generate(&config, SYSTEM_PROMPT, &prompt).await {
        Ok(s) => s,
        Err(e) => {
            return InterpretationResult {
                synthesis: String::new(),
                self_critique: String::new(),
                internal_context_used: !internal.is_empty(),
                internal_examples_count: count_examples(&internal),
                model: config.model.clone(),
                degraded: Some(format!("ollama unavailable: {}", e)),
            }
        }
    };

    // Segunda pasada: autocrítica de coherencia
    let critique_prompt = format!(
        "Consulta original: {}\n\nINTERPRETACIÓN GENERADA:\n{}\n\n{}",
        query, synthesis, CRITIQUE_PROMPT
    );
    let self_critique = ollama_generate(&config, SYSTEM_PROMPT, &critique_prompt)
        .await
        .unwrap_or_else(|_| "(autocrítica no disponible)".to_string());

    InterpretationResult {
        synthesis,
        self_critique,
        internal_context_used: !internal.is_empty(),
        internal_examples_count: count_examples(&internal),
        model: config.model.clone(),
        degraded: None,
    }
}

/// Traduce/normaliza una consulta libre a keywords de búsqueda en inglés
/// para las APIs de research (que rinden mal con oraciones en español).
/// Usa Ollama con output mínimo; si falla, devuelve None y el caller
/// cae al keyword_query heurístico.
pub async fn english_search_keywords(query: &str) -> Option<String> {
    let config = OllamaConfig {
        max_tokens: 40,
        timeout_secs: 90,
        ..OllamaConfig::default()
    };
    let prompt = format!(
        "Convertí esta consulta en EXACTAMENTE 3 keywords de búsqueda en INGLÉS, las más importantes, separadas por espacios. Solo las keywords, sin explicación.\n\nConsulta: {}",
        query
    );
    let out = ollama_generate(&config, "Sos un normalizador de queries de búsqueda. Respondé SOLO con keywords en inglés separadas por espacios.", &prompt)
        .await
        .ok()?;
    let keywords: String = out
        .split_whitespace()
        .filter(|w| w.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_'))
        .take(4)
        .collect::<Vec<_>>()
        .join(" ");
    if keywords.is_empty() {
        None
    } else {
        Some(keywords)
    }
}

fn format_findings(sources: &[DataSource]) -> String {
    let mut out = String::new();
    for source in sources {
        out.push_str(&format!("--- {} ---\n", source.name));
        for dp in &source.data_points {
            out.push_str(&format!("- {}\n", dp));
        }
        out.push('\n');
    }
    // Bound total prompt size for local models
    if out.len() > 6000 {
        out.truncate(6000);
        out.push_str("\n... (truncado)");
    }
    out
}

fn count_examples(internal: &str) -> usize {
    internal.matches("--- Example").count()
}

/// Llama a Ollama /api/generate (blocking JSON, non-streaming).
async fn ollama_generate(config: &OllamaConfig, system: &str, prompt: &str) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(config.timeout_secs))
        .build()
        .map_err(|e| format!("http client: {}", e))?;

    let body = serde_json::json!({
        "model": config.model,
        "system": system,
        "prompt": prompt,
        "stream": false,
        "keep_alive": "30m",
        "options": {
            "temperature": 0.4,
            "num_predict": config.max_tokens,
        }
    });

    // Un retry ante errores de transporte: Ollama en CPU puede resetear la
    // conexión si el modelo se descarga entre llamadas consecutivas.
    let mut last_err = String::new();
    for attempt in 0..2 {
        if attempt > 0 {
            tokio::time::sleep(std::time::Duration::from_secs(3)).await;
        }
        let result = async {
            let resp = client
                .post(format!("{}/api/generate", config.base_url))
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("request failed: {}", e))?;

            if !resp.status().is_success() {
                return Err(format!("ollama status {}", resp.status()));
            }

            let json: serde_json::Value = resp
                .json()
                .await
                .map_err(|e| format!("parse response: {}", e))?;

            json.get("response")
                .and_then(|r| r.as_str())
                .map(|s| s.trim().to_string())
                .ok_or_else(|| "empty response".to_string())
        }
        .await;
        match result {
            Ok(text) => return Ok(text),
            Err(e) => last_err = e,
        }
    }
    Err(last_err)
}

// ─── Knowledge flywheel: destilación al dataset canónico ────────────────────

/// Si la interpretación fue exitosa (no degradada y con síntesis), guarda un
/// ejemplo de aprendizaje en `.agents/training/canonical/self_generated/`
/// para que el RAG futuro se enriquezca con lo investigado.
/// Confidence baja (0.55) porque es conocimiento destilado por LLM, no verificado.
pub fn record_learning(
    query: &str,
    result: &InterpretationResult,
    sources_count: usize,
) -> Result<(), String> {
    if result.degraded.is_some() || result.synthesis.trim().is_empty() {
        return Ok(());
    }

    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("training")
        .join("canonical")
        .join("self_generated");
    std::fs::create_dir_all(&dir).map_err(|e| format!("mkdir: {}", e))?;
    let path = dir.join("research_learnings.jsonl");

    // Dedup: no re-aprender una query ya destilada (el archivo crece
    // append-only; comparar contra input.query y prompt legacy).
    if let Ok(content) = std::fs::read_to_string(&path) {
        let q = query.trim().to_lowercase();
        let seen = content.lines().any(|line| {
            serde_json::from_str::<serde_json::Value>(line)
                .ok()
                .and_then(|v| {
                    v.pointer("/input/query")
                        .or_else(|| v.get("prompt"))
                        .and_then(|x| x.as_str())
                        .map(|s| s.trim().to_lowercase() == q)
                })
                .unwrap_or(false)
        });
        if seen {
            return Ok(());
        }
    }

    let response = format!(
        "Síntesis: {}\n\nAutocrítica del sistema: {}",
        result.synthesis.trim(),
        result.self_critique.trim()
    );
    // Formato SFT canónico ({task_id, domain, input.query, expected_output})
    // — CanonicalDataset::load solo indexa este schema; el formato
    // {prompt,response} anterior quedaba fuera del retrieval (bug 2026-11-11).
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let record = serde_json::json!({
        "task_id": format!("rl_{nanos}"),
        "domain": "research:interpretation",
        "input": { "query": query },
        "expected_output": response.chars().take(4000).collect::<String>(),
        "confidence": 0.55,
        "source": "automated",
        "metadata": {
            "type": "research_learning",
            "sources_retrieved": sources_count,
            "model": result.model,
            "internal_context_used": result.internal_context_used,
            "recorded_at": chrono::Utc::now().to_rfc3339(),
        }
    });

    use std::io::Write;
    let mut file = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| format!("open {}: {}", path.display(), e))?;
    writeln!(file, "{}", serde_json::to_string(&record).unwrap())
        .map_err(|e| format!("write: {}", e))
}

// ─── Internal knowledge (canonical dataset) ──────────────────────────────────

struct InternalExample {
    text: String,
}

/// Carga ejemplos del dataset canónico de ByeBut y recupera los más relevantes
/// por keyword overlap con la query. Path: <workspace>/.agents/training/canonical
fn load_internal_context(query: &str) -> String {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("training")
        .join("canonical");

    let examples = load_examples(&root);
    if examples.is_empty() {
        return String::new();
    }

    let q_words = words(query);
    let mut scored: Vec<(usize, &InternalExample)> = examples
        .iter()
        .map(|ex| {
            let ew = words(&ex.text);
            (q_words.intersection(&ew).count(), ex)
        })
        .filter(|(s, _)| *s > 0)
        .collect();
    scored.sort_by(|a, b| b.0.cmp(&a.0));

    let mut out = String::new();
    for (i, (_, ex)) in scored.iter().take(3).enumerate() {
        let text: String = ex.text.chars().take(900).collect();
        out.push_str(&format!("--- Example {} ---\n{}\n\n", i + 1, text));
    }
    out
}

fn load_examples(dir: &Path) -> Vec<InternalExample> {
    let mut examples = Vec::new();
    let Ok(entries) = std::fs::read_dir(dir) else {
        return examples;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            if let Ok(sub) = std::fs::read_dir(&path) {
                for sub_entry in sub.flatten() {
                    collect_jsonl(&sub_entry.path(), &mut examples);
                }
            }
        } else {
            collect_jsonl(&path, &mut examples);
        }
    }
    examples
}

fn collect_jsonl(path: &Path, examples: &mut Vec<InternalExample>) {
    if path.extension().and_then(|e| e.to_str()) != Some("jsonl") {
        return;
    }
    let Ok(content) = std::fs::read_to_string(path) else {
        return;
    };
    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let text = serde_json::from_str::<serde_json::Value>(line)
            .ok()
            .and_then(|v| {
                ["query", "input", "content", "text", "expected_output", "output", "response", "answer", "solution"]
                    .iter()
                    .find_map(|k| {
                        v.get(*k)
                            .and_then(|x| x.as_str().map(String::from).or_else(|| {
                                x.as_object().map(|o| o.values().filter_map(|y| y.as_str()).collect::<Vec<_>>().join(" "))
                            }))
                    })
            })
            .unwrap_or_else(|| line.to_string());
        if text.len() > 40 {
            examples.push(InternalExample {
                text: text.chars().take(3000).collect(),
            });
        }
    }
}

fn words(text: &str) -> HashSet<String> {
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.len() > 2)
        .map(String::from)
        .collect()
}

