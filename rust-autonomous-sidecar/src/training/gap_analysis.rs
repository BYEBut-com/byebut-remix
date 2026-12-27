//! Training loop — análisis de gaps del dataset canónico y generación de
//! preguntas de alto valor para el "oráculo" (LLM externo o agente humano).
//!
//! Cierra el ciclo: detectar qué sabe poco el sistema → formular preguntas
//! concretas → las respuestas vuelven como ejemplos SFT validados vía
//! `POST /api/v1/subagents/dataset/examples` → CanonicalDataset crece →
//! los agentes RAG y el predictor mejoran en la próxima inferencia.
//!
//! Fuentes de gaps:
//! 1. Cobertura del dataset: dominios/archivos con pocos ejemplos indexables.
//! 2. Unknown unknowns del prediction engine (:8087 /learning/unknown-unknowns).
//! 3. (opt-in) Preguntas generadas por el LLM local — `use_llm=true`.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

const CANONICAL_DIR: &str = ".agents/training/canonical";
const DEFAULT_PREDICTION_URL: &str = "http://127.0.0.1:8087";
/// Debajo de este umbral un dominio se considera "thin" (gap de cobertura).
const MIN_EXAMPLES_PER_DOMAIN: usize = 10;

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
}

fn canonical_dir() -> PathBuf {
    repo_root().join(CANONICAL_DIR)
}

fn prediction_base_url() -> String {
    std::env::var("RUST_PREDICTION_SIDECAR_URL")
        .unwrap_or_else(|_| DEFAULT_PREDICTION_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

// ─── Tipos públicos ──────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct DomainCoverage {
    pub domain: String,
    pub source_file: String,
    pub indexable_examples: usize,
}

#[derive(Debug, Serialize)]
pub struct Gap {
    /// "thin_domain" | "unknown_unknown" | "file_coverage"
    pub kind: String,
    pub domain: String,
    pub detail: String,
    /// 1 (bajo) .. 5 (crítico)
    pub severity: u8,
}

#[derive(Debug, Serialize)]
pub struct TrainingQuestion {
    pub id: String,
    pub domain: String,
    pub question: String,
    /// Contexto que ayuda al oráculo a responder con precisión.
    pub context: String,
    pub priority: u8,
    /// "thin_domain" | "unknown_unknown" | "llm_generated"
    pub source: String,
}

#[derive(Debug, Serialize)]
pub struct GapAnalysisReport {
    pub total_indexable_examples: usize,
    pub total_records_scanned: usize,
    pub domains: Vec<DomainCoverage>,
    pub gaps: Vec<Gap>,
    pub unknown_unknowns_count: usize,
    pub timestamp: String,
}

// ─── Cobertura del dataset ───────────────────────────────────────────────

/// Cuenta ejemplos indexables por (archivo, dominio). "Indexable" replica
/// la lógica de CanonicalDataset::load: schema SFT {input.query,
/// expected_output}, knowledge {pain_point, solution} y legacy
/// {prompt, response}.
fn scan_coverage() -> (Vec<DomainCoverage>, usize, usize) {
    let mut per_file_domain: HashMap<(String, String), usize> = HashMap::new();
    let mut total_records = 0usize;
    let mut total_indexable = 0usize;
    // Repo local del deployment (BYEBUT_REPO → "byebut-remix").
    let local_repo = rust_shared_modules::learning::repo_tag();

    let mut files = Vec::new();
    collect_jsonl(&canonical_dir(), &mut files);
    files.sort();

    for file in files {
        let file_name = file
            .file_name()
            .map(|f| f.to_string_lossy().to_string())
            .unwrap_or_default();
        let Ok(content) = fs::read_to_string(&file) else {
            continue;
        };
        for line in content.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            total_records += 1;
            let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
                continue;
            };
            // Repo namespacing: la cobertura refleja solo el repo local —
            // records de otro repo no alimentan el RAG de este deployment.
            if rust_shared_modules::learning::record_repo(&v) != local_repo {
                continue;
            }
            let domain = v
                .get("domain")
                .and_then(|d| d.as_str())
                .unwrap_or("general")
                .to_string();
            let indexable = v
                .pointer("/input/query")
                .and_then(|q| q.as_str())
                .is_some_and(|q| !q.trim().is_empty())
                && v.get("expected_output").is_some_and(|o| !o.is_null())
                || v.get("pain_point").and_then(|p| p.as_str()).is_some()
                    && v.get("solution").and_then(|s| s.as_str()).is_some()
                || v.get("prompt").and_then(|p| p.as_str()).is_some()
                    && v.get("response").and_then(|r| r.as_str()).is_some();
            if indexable {
                *per_file_domain
                    .entry((file_name.clone(), domain.clone()))
                    .or_insert(0) += 1;
                total_indexable += 1;
            }
        }
    }

    let mut domains: Vec<DomainCoverage> = per_file_domain
        .into_iter()
        .map(|((source_file, domain), indexable_examples)| DomainCoverage {
            domain,
            source_file,
            indexable_examples,
        })
        .collect();
    domains.sort_by(|a, b| a.domain.cmp(&b.domain).then(a.source_file.cmp(&b.source_file)));
    (domains, total_records, total_indexable)
}

fn collect_jsonl(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_jsonl(&path, out);
        } else if path.extension().is_some_and(|e| e == "jsonl") {
            out.push(path);
        }
    }
}

// ─── Unknown unknowns del prediction engine ─────────────────────────────

async fn fetch_unknown_unknowns() -> Vec<serde_json::Value> {
    let base = prediction_base_url();
    let url = format!("{}/api/v1/predictions/learning/unknown-unknowns", base);
    crate::power::ensure_url(&base).await;
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(4))
        .build()
    {
        Ok(c) => c,
        Err(_) => return Vec::new(),
    };
    let mut req = client.get(&url);
    // :8087 exige X-Sidecar-Key en /api/v1/predictions/* — sin header da 401.
    if let Some(key) = std::env::var("SIDECAR_API_KEY").ok().filter(|k| !k.trim().is_empty()) {
        req = req.header("X-Sidecar-Key", key);
    }
    let Ok(resp) = req.send().await else {
        return Vec::new();
    };
    let Ok(json) = resp.json::<serde_json::Value>().await else {
        return Vec::new();
    };
    json.get("unknown_unknowns")
        .and_then(|u| u.as_array())
        .cloned()
        .unwrap_or_default()
}

// ─── Gap analysis ────────────────────────────────────────────────────────

/// Agrega dominios "thin" (pocos ejemplos) y unknown unknowns como gaps
/// priorizados. Los dominios con >= MIN_EXAMPLES_PER_DOMAIN no generan gap.
pub async fn gap_analysis() -> GapAnalysisReport {
    let (domains, total_records, total_indexable) = scan_coverage();

    // Agregar por dominio (un dominio puede vivir en varios archivos).
    let mut by_domain: HashMap<String, usize> = HashMap::new();
    for d in &domains {
        *by_domain.entry(d.domain.clone()).or_insert(0) += d.indexable_examples;
    }

    let mut gaps = Vec::new();
    for (domain, count) in &by_domain {
        if *count < MIN_EXAMPLES_PER_DOMAIN {
            let severity = if *count == 0 { 5 } else if *count < 5 { 4 } else { 3 };
            gaps.push(Gap {
                kind: "thin_domain".to_string(),
                domain: domain.clone(),
                detail: format!(
                    "Dominio '{}' tiene solo {} ejemplos indexables (umbral {})",
                    domain, count, MIN_EXAMPLES_PER_DOMAIN
                ),
                severity,
            });
        }
    }
    // Dominios ordenados por severidad desc para priorización estable.
    gaps.sort_by(|a, b| b.severity.cmp(&a.severity).then(a.domain.cmp(&b.domain)));

    let unknowns = fetch_unknown_unknowns().await;
    for u in &unknowns {
        let deviation = u
            .get("deviation_pct")
            .and_then(|d| d.as_f64())
            .unwrap_or(0.0);
        let severity = if deviation > 100.0 {
            5
        } else if deviation > 75.0 {
            4
        } else if deviation > 50.0 {
            3
        } else {
            2
        };
        gaps.push(Gap {
            kind: "unknown_unknown".to_string(),
            domain: u
                .get("domain")
                .and_then(|d| d.as_str())
                .unwrap_or("general")
                .to_string(),
            detail: format!(
                "{} — desviación {:.1}% ({}): {}",
                u.get("error_type").and_then(|e| e.as_str()).unwrap_or("error"),
                deviation,
                u.get("detected_at").and_then(|d| d.as_str()).unwrap_or("?"),
                u.get("context").and_then(|c| c.as_str()).unwrap_or("")
            ),
            severity,
        });
    }
    gaps.sort_by(|a, b| b.severity.cmp(&a.severity));

    GapAnalysisReport {
        total_indexable_examples: total_indexable,
        total_records_scanned: total_records,
        domains,
        unknown_unknowns_count: unknowns.len(),
        gaps,
        timestamp: chrono::Utc::now().to_rfc3339(),
    }
}

// ─── Temas prioritarios (curriculum dirigido) ────────────────────────────
//
// `.agents/data/curriculum/themes.json` declara temas que el humano/swarm
// quiere que el sistema aprenda aunque el gap-analysis no los detecte como
// thin (ej. calibración ML, observabilidad, control theory). Se inyectan
// como preguntas semilla con source="priority_theme" AL FRENTE de las
// derivadas de gaps — la prioridad declarada gana sobre la inferida.
// Editar el JSON no requiere recompilar; archivo ausente/malformado = sin
// temas prioritarios (fail-open, el curriculum sigue con gaps).

#[derive(Debug, Deserialize)]
struct ThemeFile {
    #[serde(default)]
    themes: Vec<PriorityTheme>,
}

#[derive(Debug, Deserialize)]
struct PriorityTheme {
    id: String,
    #[serde(default)]
    title: String,
    domain: String,
    #[serde(default = "default_theme_priority")]
    priority: u8,
    #[serde(default = "default_true")]
    enabled: bool,
    #[serde(default)]
    questions: Vec<String>,
}

fn default_theme_priority() -> u8 {
    3
}

fn default_true() -> bool {
    true
}

fn themes_path() -> PathBuf {
    repo_root()
        .join(".agents")
        .join("data")
        .join("curriculum")
        .join("themes.json")
}

/// Lee los temas prioritarios declarados en disco. Fail-open: cualquier
/// error de IO/parse devuelve lista vacía.
fn load_priority_themes() -> Vec<PriorityTheme> {
    let Ok(content) = fs::read_to_string(themes_path()) else {
        return Vec::new();
    };
    serde_json::from_str::<ThemeFile>(&content)
        .map(|f| f.themes)
        .unwrap_or_default()
}

// ─── Generación de preguntas ─────────────────────────────────────────────

/// Queries ya respondidas para no re-preguntar. Cubre dos fuentes:
/// - `self_training.jsonl`: ejemplos SFT con `input.query`.
/// - `curriculum_learnings.jsonl`: respuestas del propio auto-curriculum
///   (`query` top-level) — sin esto, cada ciclo de 6h re-generaba y
///   re-respondía las mismas preguntas (~25-60s de CPU c/u en el fast
///   model) aunque el battery dedup_key descartara el record duplicado.
fn existing_queries() -> HashSet<String> {
    let mut seen = HashSet::new();
    let dir = canonical_dir().join("self_generated");
    for file in ["self_training.jsonl", "curriculum_learnings.jsonl"] {
        let Ok(content) = fs::read_to_string(dir.join(file)) else {
            continue;
        };
        for line in content.lines() {
            let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
                continue;
            };
            // Ambos archivos se persisten vía battery/record → shape SFT
            // {input.query}; se acepta también `query` top-level por si
            // algún writer futuro usa QA shape.
            let q = v
                .pointer("/input/query")
                .and_then(|q| q.as_str())
                .or_else(|| v.get("query").and_then(|q| q.as_str()));
            if let Some(q) = q {
                seen.insert(normalize_question(q));
            }
        }
    }
    seen
}

fn normalize_question(q: &str) -> String {
    q.trim().to_lowercase()
}

/// Genera preguntas de entrenamiento priorizadas a partir de los gaps.
/// `use_llm=true` enriquece con preguntas generadas por el modelo local
/// (BYEBUT_FAST_MODEL, ~25s/pregunta en CPU — usar con parcimonio).
pub async fn generate_questions(limit: usize, use_llm: bool) -> Vec<TrainingQuestion> {
    let limit = limit.clamp(1, 100);
    let report = gap_analysis().await;
    let seen = existing_queries();
    let mut questions: Vec<TrainingQuestion> = Vec::new();
    let mut seen_q: HashSet<String> = HashSet::new();
    let mut counter = 0u64;

    let push = |domain: &str, question: String, context: &str, priority: u8, source: &str,
                    questions: &mut Vec<TrainingQuestion>,
                    seen_q: &mut HashSet<String>,
                    counter: &mut u64| {
        let norm = normalize_question(&question);
        if seen.contains(&norm) || !seen_q.insert(norm) {
            return;
        }
        *counter += 1;
        questions.push(TrainingQuestion {
            id: format!("tq_{counter}"),
            domain: domain.to_string(),
            question,
            context: context.to_string(),
            priority,
            source: source.to_string(),
        });
    };

    // 0. Temas prioritarios declarados en themes.json — van primero porque
    // son prioridad explícita del operador, no gaps inferidos.
    for theme in load_priority_themes() {
        if !theme.enabled {
            continue;
        }
        let label = if theme.title.is_empty() {
            theme.id.clone()
        } else {
            format!("{} ({})", theme.title, theme.id)
        };
        let context = format!("Tema prioritario del curriculum: {}", label);
        for question in &theme.questions {
            if questions.len() >= limit {
                break;
            }
            push(
                &theme.domain,
                question.trim().to_string(),
                &context,
                theme.priority,
                "priority_theme",
                &mut questions,
                &mut seen_q,
                &mut counter,
            );
        }
    }

    // 1. Preguntas desde unknown unknowns (las fallas reales del predictor).
    let unknowns = fetch_unknown_unknowns().await;
    for u in &unknowns {
        if questions.len() >= limit {
            break;
        }
        let prediction_id = u
            .get("prediction_id")
            .and_then(|p| p.as_str())
            .unwrap_or("desconocida");
        let deviation = u
            .get("deviation_pct")
            .and_then(|d| d.as_f64())
            .unwrap_or(0.0);
        let error_type = u
            .get("error_type")
            .and_then(|e| e.as_str())
            .unwrap_or("error");
        let domain = u
            .get("domain")
            .and_then(|d| d.as_str())
            .unwrap_or("general");
        let context = format!(
            "Unknown unknown detectado por PredictionLearningEngine: tipo={}, desviación={:.1}%, contexto={}",
            error_type,
            deviation,
            u.get("context").and_then(|c| c.as_str()).unwrap_or("")
        );
        push(
            domain,
            format!(
                "¿Por qué la predicción {} falló con {} ({:.0}%) y qué regla de calibración evitaría ese error en el Prediction Engine de ByeBut?",
                prediction_id, error_type, deviation
            ),
            &context,
            5,
            "unknown_unknown",
            &mut questions,
            &mut seen_q,
            &mut counter,
        );
    }

    // 2. Preguntas template por dominio thin.
    let thin_domains: Vec<&Gap> = report
        .gaps
        .iter()
        .filter(|g| g.kind == "thin_domain")
        .collect();
    for gap in thin_domains {
        if questions.len() >= limit {
            break;
        }
        let d = &gap.domain;
        for q in template_questions_for_domain(d) {
            if questions.len() >= limit {
                break;
            }
            push(
                d,
                q,
                &format!("Dominio con cobertura insuficiente: {}", gap.detail),
                gap.severity,
                "thin_domain",
                &mut questions,
                &mut seen_q,
                &mut counter,
            );
        }
    }

    // 3. (opt-in) Preguntas LLM sobre los gaps de mayor prioridad.
    if use_llm && questions.len() < limit {
        if let Ok(extra) = llm_questions(&report.gaps, limit - questions.len()).await {
            for (domain, question, context) in extra {
                if questions.len() >= limit {
                    break;
                }
                push(
                    &domain,
                    question,
                    &context,
                    3,
                    "llm_generated",
                    &mut questions,
                    &mut seen_q,
                    &mut counter,
                );
            }
        }
    }

    questions.truncate(limit);
    questions
}

/// Preguntas template por dominio — determinísticas, sin costo de inferencia.
fn template_questions_for_domain(domain: &str) -> Vec<String> {
    let d = domain.to_lowercase();
    let mut qs = vec![format!(
        "¿Qué endpoints y módulos del workspace ByeBut cubren el dominio '{}' y cómo se conectan entre sí?",
        domain
    )];
    if d.contains("repo") || d.contains("code") || d.contains("predictor") {
        qs.push(
            "¿Qué puerto usa cada sidecar Rust del workspace ByeBut y qué responsabilidad tiene cada uno?"
                .to_string(),
        );
        qs.push(
            "¿Cómo funciona el self-training loop de ByeBut: del output de un agente al dataset canónico y de vuelta a la inferencia RAG?"
                .to_string(),
        );
    }
    if d.contains("research") || d.contains("knowledge") {
        qs.push(
            "¿Qué fuentes web usa WebResearchClient del prediction engine y cómo se destilan los hallazgos al knowledge flywheel?"
                .to_string(),
        );
    }
    if d.contains("fusion") || d.contains("math") {
        qs.push(
            "¿Qué hacen los 7 fusion engines (DPG, RDF, EPS, CAG, QSP, DQG, BNF) y qué endpoints los exponen?"
                .to_string(),
        );
    }
    if d.contains("agent") || d.contains("subagent") || d.contains("orchestr") {
        qs.push(
            "¿Qué agentes están registrados en el SubagentOrchestrator del rust-autonomous-sidecar y cuáles son reales vs stubs?"
                .to_string(),
        );
    }
    if qs.len() == 1 {
        qs.push(format!(
            "¿Qué sabe ByeBut sobre '{}' y qué capacidad concreta lo demuestra con código real?",
            domain
        ));
    }
    qs
}

/// Generación LLM opcional: pide al modelo local preguntas de entrenamiento
/// sobre los gaps prioritarios. Usa BYEBUT_FAST_MODEL (default
/// qwen2.5:1.5b-instruct) para no saturar la CPU.
async fn llm_questions(
    gaps: &[Gap],
    limit: usize,
) -> Result<Vec<(String, String, String)>, String> {
    use rust_shared_modules::llm::ollama::{OllamaClient, OllamaConfig};

    let model = std::env::var("BYEBUT_FAST_MODEL")
        .unwrap_or_else(|_| "qwen2.5:1.5b-instruct".to_string());
    let mut config = OllamaConfig::default();
    config.model = model;
    config.timeout = Duration::from_secs(180);
    let client = OllamaClient::new(config);

    let gap_list: String = gaps
        .iter()
        .take(8)
        .map(|g| format!("- [{}] {}: {}", g.severity, g.kind, g.detail))
        .collect::<Vec<_>>()
        .join("\n");

    let prompt = format!(
        "Sos el generador de preguntas de entrenamiento del sistema ByeBut.\n\nGAPS DETECTADOS en el dataset canónico:\n{}\n\nGenerá {} training questions IN ENGLISH (the language of the codebase, docs and canonical knowledge — English commands development), una por línea, con este formato exacto:\nDOMAIN|pregunta concreta y específica que un oráculo podría responder con conocimiento real del repo\n\nSé específico: mencioná módulos, endpoints, puertos o conceptos reales de ByeBut. Nada genérico.",
        gap_list, limit.min(10)
    );

    let out = client
        .generate_with_system(
            "Sos un generador de datasets de entrenamiento. Respondé SOLO con líneas en formato DOMINIO|pregunta, sin numeración ni explicaciones.",
            &prompt,
            600,
        )
        .await?;

    let mut result = Vec::new();
    for line in out.lines() {
        let line = line.trim().trim_start_matches(|c: char| c.is_ascii_digit() || c == '.' || c == '-' || c == '*');
        let Some((domain, question)) = line.split_once('|') else {
            continue;
        };
        let domain = domain.trim();
        let question = question.trim();
        if domain.is_empty() || question.len() < 15 {
            continue;
        }
        result.push((
            domain.to_string(),
            question.to_string(),
            format!("Generada por LLM local sobre gaps: {}", gap_list.lines().next().unwrap_or("")),
        ));
        if result.len() >= limit {
            break;
        }
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn themes_json_parses_and_has_questions() {
        let themes = load_priority_themes();
        assert!(
            !themes.is_empty(),
            "themes.json ausente o vacío — el curriculum prioritario no cargaría"
        );
        for t in &themes {
            assert!(!t.id.is_empty(), "theme sin id");
            assert!(!t.domain.is_empty(), "theme {} sin domain", t.id);
            assert!(
                !t.questions.is_empty(),
                "theme {} sin preguntas",
                t.id
            );
            for q in &t.questions {
                assert!(q.trim().len() > 15, "pregunta corta en {}: {:?}", t.id, q);
            }
        }
    }
}
