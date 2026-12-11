//! ImprovementDiscoveryAgent — motor de descubrimiento de mejoras
//! determinístico (sin LLM) sobre el propio código del repo.
//!
//! Responde la pregunta "iterá sobre el código y decime qué mejorar" con
//! evidencia, no con texto plausible: escanea el workspace, detecta
//! señales objetivas (smells, deuda, wiring, docs stale) y las cruza con
//! un catálogo de patrones de mejora conocidos → proposal cards
//! rankeadas por un score determinístico.
//!
//! Señales locales (scan propio, acotado por `max_files`):
//! - archivos grandes (>800 líneas), nesting profundo (>12 espacios),
//!   `unwrap()`/`unsafe`/`todo!`/`unimplemented!` en código de producción
//! - módulos `#[deprecated]`/"DEPRECATED" que SIGUEN referenciados
//! - variables de entorno leídas en código pero ausentes de `.env.example`
//! - módulos `pub` con >=5 `pub fn` y sin tests (heurística)
//!
//! Señales de reportes previos (si existen — los consumen, no los duplican):
//! - `reports/semantic-review-latest.json` (veredictos wire_*/prune_*)
//! - `reports/orphan-analysis-latest.json` (buckets muertos)
//! - `reports/doc-freshness-latest.json` (docs stale / learnings dormidos)
//!
//! Aprendizaje sin LLM: `reports/improvement-pattern-stats.json` acumula
//! outcomes por patrón (`record_outcome` mode). El score de cada patrón
//! se pondera por su tasa de éxito histórica — el ranking mejora solo.
//!
//! Predictor: cada proposal top-N lleva `predicted_effect` +
//! `verify_with` (agente real que puede verificarla) → cierra el loop
//! predict→execute→learn vía PredictionValidationAgent :8087.
//!
//! Config:
//! - `IMPROVEMENT_MAX_FILES` (default 1500) — tope de archivos escaneados.
//! - `IMPROVEMENT_MAX_PROPOSALS` (default 25) — tope de cards emitidas.
//! - `IMPROVEMENT_STATS_PATH` — override del archivo de stats.
//! - Parámetros del task: `mode` (scan|catalog|record_outcome|cognitive_discovery),
//!   `max_files`, `max_proposals`, `min_score`, `include_reports` (bool),
//!   `dirs` (array de subdirs a escanear, default repos fuente),
//!   `pattern_id` + `outcome` (implemented|rejected|failed) para
//!   record_outcome. cognitive_discovery extra: `semantic_embeddings`
//!   (bool, embeddings nomic-embed-text vía :8092), `embed_timeout_secs`,
//!   `market_research` (bool, self-call a ContextBrokerAgent),
//!   `market_research_top_n`, `market_research_timeout_secs`.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use regex::Regex;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Component, Path, PathBuf};

const REPORTS_DIR: &str = "reports";
const DEFAULT_MAX_FILES: usize = 1500;
const DEFAULT_MAX_PROPOSALS: usize = 25;
const LARGE_FILE_LINES: usize = 800;
const DEEP_NEST_THRESHOLD: usize = 12;
const MAX_FILE_BYTES: u64 = 512 * 1024;

/// Raíces de código escaneadas por default (relativas al workspace).
const DEFAULT_SCAN_DIRS: &[&str] = &[
    "rust-sidecar/src",
    "rust-sidecar-core/src",
    "rust-autonomous-sidecar/src",
    "rust-shared-modules/src",
    "server",
    "landing-next/src",
    "device-agent",
];

const SOURCE_EXTS: &[&str] = &["rs", "ts", "tsx", "py"];

fn workspace_root() -> PathBuf {
    std::env::var("BYEBUT_WORKSPACE_ROOT")
        .map(PathBuf::from)
        .ok()
        .or_else(|| {
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .map(|p| p.to_path_buf())
        })
        .unwrap_or_else(|| PathBuf::from("."))
}

fn env_usize(name: &str, default: usize) -> usize {
    std::env::var(name)
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(default)
}

fn param_usize(task: &Task, name: &str, default: usize) -> usize {
    task.parameters
        .get(name)
        .and_then(|v| v.as_u64())
        .map(|v| v as usize)
        .unwrap_or(default)
}

fn param_bool(task: &Task, name: &str, default: bool) -> bool {
    task.parameters
        .get(name)
        .and_then(|v| v.as_bool())
        .unwrap_or(default)
}

// ─── Catálogo de patrones de mejora ────────────────────────────────────
//
// Cada patrón: firma detectable + receta + esfuerzo/riesgo base.
// `executor_hint` sugiere el agente real que puede verificar/ejecutar.

struct Pattern {
    id: &'static str,
    title: &'static str,
    impact: f64,          // 0..100 — peso base de la mejora
    effort: &'static str, // S | M | L
    risk: &'static str,   // low | medium | high
    executor: &'static str,
    description: &'static str,
}

const PATTERNS: &[Pattern] = &[
    Pattern {
        id: "delegate_verify_loop",
        title: "El código delegado falla la verificación",
        impact: 80.0,
        effort: "M",
        risk: "low",
        executor: "CodeGenerationAgent",
        description: "Delegar una reparación basada en el error del verificador, volver a verificar y registrar el resultado.",
    },
    Pattern {
        id: "deprecated_module_referenced",
        title: "Módulo deprecado aún referenciado",
        impact: 80.0,
        effort: "M",
        risk: "medium",
        executor: "PatchAgent",
        description: "Un módulo marcado DEPRECATED sigue siendo importado/usado. Migrar consumidores al reemplazo canónico o eliminar el módulo — reduce confusión arquitectónica y superficie duplicada.",
    },
    Pattern {
        id: "large_file_split",
        title: "Archivo sobredimensionado",
        impact: 70.0,
        effort: "L",
        risk: "medium",
        executor: "CodeAnalysisAgent",
        description: "Archivo >800 líneas: candidato a split por responsabilidad. Reduce costo de review y merge conflicts.",
    },
    Pattern {
        id: "deep_nesting_refactor",
        title: "Nesting profundo",
        impact: 65.0,
        effort: "M",
        risk: "low",
        executor: "WarningCleanerAgent",
        description: "Muchas líneas con indentación >=12 espacios: refactor a early-returns/guard clauses. Baja complejidad ciclomática.",
    },
    Pattern {
        id: "unwrap_in_production",
        title: "unwrap()/expect() en código de producción",
        impact: 75.0,
        effort: "M",
        risk: "low",
        executor: "AutoRepairAgent",
        description: "Panics potenciales en paths no-test. Reemplazar por ?/map_err según el error type del módulo.",
    },
    Pattern {
        id: "todo_fixme_density",
        title: "Densidad alta de TODO/FIXME/HACK",
        impact: 55.0,
        effort: "S",
        risk: "low",
        executor: "PlanningAgent",
        description: "Deuda explícita acumulada. Triar: convertir en issues/AGENTS.md o resolver los triviales.",
    },
    Pattern {
        id: "missing_tests",
        title: "Módulos pub sin cobertura de tests",
        impact: 70.0,
        effort: "M",
        risk: "low",
        executor: "UnitTestAgent",
        description: "Archivos con >=5 funciones públicas y sin #[cfg(test)] ni tests/ hermano. Scaffold de tests unitarios.",
    },
    Pattern {
        id: "env_var_undeclared",
        title: "Env vars leídas pero no declaradas en .env.example",
        impact: 60.0,
        effort: "S",
        risk: "low",
        executor: "EnvMeshAgent",
        description: "Variables usadas en código ausentes de los .env.example: rompe onboarding y despliegues. Documentar o eliminar.",
    },
    Pattern {
        id: "dead_code_action",
        title: "Código muerto accionable (semantic review)",
        impact: 65.0,
        effort: "S",
        risk: "low",
        executor: "SemanticReviewAgent",
        description: "Veredictos wire_*/prune_* del último semantic-review: conectar capacidades huérfanas o podar residuos.",
    },
    Pattern {
        id: "orphan_module",
        title: "Módulos huérfanos del orphan-analysis",
        impact: 60.0,
        effort: "M",
        risk: "medium",
        executor: "SemanticReviewAgent",
        description: "Buckets unreachable/dead_island del último orphan-analysis: wirear o eliminar.",
    },
    Pattern {
        id: "stale_docs",
        title: "Documentación canónica desactualizada",
        impact: 50.0,
        effort: "S",
        risk: "low",
        executor: "DocFreshnessAgent",
        description: "Docs con fecha de revisión vieja vs actividad real del repo + learnings dormidos en la battery.",
    },
];

fn pattern_by_id(id: &str) -> Option<&'static Pattern> {
    PATTERNS.iter().find(|p| p.id == id)
}

// ─── Stats históricas (aprendizaje sin LLM) ────────────────────────────

fn stats_path(workspace: &Path) -> PathBuf {
    std::env::var("IMPROVEMENT_STATS_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|_| {
            workspace
                .join(REPORTS_DIR)
                .join("improvement-pattern-stats.json")
        })
}

fn task_allowed_files(task: &Task) -> Option<Vec<String>> {
    task.parameters.get("allowed_files").map(|value| {
        value
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|file| {
                file.as_str()
                    .or_else(|| file.get("path").and_then(Value::as_str))
                    .map(str::to_string)
            })
            .collect()
    })
}

fn normalized_relative_path(path: &Path) -> Option<String> {
    let mut parts = Vec::new();
    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::Normal(part) => parts.push(part.to_string_lossy().to_string()),
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => return None,
        }
    }
    (!parts.is_empty()).then(|| parts.join("/"))
}

fn write_path_allowed(workspace: &Path, path: &Path, allowed_files: Option<&[String]>) -> bool {
    let Some(allowed_files) = allowed_files else {
        return true;
    };
    let relative_path = if path.is_absolute() {
        let Ok(relative) = path.strip_prefix(workspace) else {
            return false;
        };
        relative
    } else {
        path
    };
    let Some(actual) = normalized_relative_path(relative_path) else {
        return false;
    };
    allowed_files
        .iter()
        .filter_map(|allowed| normalized_relative_path(Path::new(allowed)))
        .any(|allowed| allowed == actual)
}

fn scan_report_paths(
    workspace: &Path,
    stamp: &str,
    allowed_files: Option<&[String]>,
) -> Result<Vec<PathBuf>, String> {
    let reports_dir = workspace.join(REPORTS_DIR);
    let latest = reports_dir.join("improvements-latest.json");
    if !write_path_allowed(workspace, &latest, allowed_files) {
        return Err("reports/improvements-latest.json no está permitido por allowed_files".into());
    }
    if allowed_files.is_some() {
        return Ok(vec![latest]);
    }
    Ok(vec![latest, reports_dir.join(format!("improvements-{stamp}.json"))])
}

fn load_stats(workspace: &Path) -> HashMap<String, (u32, u32, u32)> {
    // pattern_id -> (implemented, rejected, failed)
    let path = stats_path(workspace);
    fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v.get("patterns").and_then(|p| p.as_object()).cloned())
        .map(|obj| {
            obj.iter()
                .filter_map(|(k, v)| {
                    Some((
                        k.clone(),
                        (
                            v.get("implemented").and_then(|x| x.as_u64()).unwrap_or(0) as u32,
                            v.get("rejected").and_then(|x| x.as_u64()).unwrap_or(0) as u32,
                            v.get("failed").and_then(|x| x.as_u64()).unwrap_or(0) as u32,
                        ),
                    ))
                })
                .collect()
        })
        .unwrap_or_default()
}

fn success_multiplier(stats: &HashMap<String, (u32, u32, u32)>, pattern_id: &str) -> f64 {
    // Beta(1,1) suavizado: (implemented+1) / (total+2) → 0.5 sin historia.
    match stats.get(pattern_id) {
        Some(&(imp, rej, fail)) => (imp as f64 + 1.0) / ((imp + rej + fail) as f64 + 2.0),
        None => 0.5,
    }
}

fn record_outcome(
    workspace: &Path,
    pattern_id: &str,
    outcome: &str,
    allowed_files: Option<&[String]>,
) -> Result<Value, String> {
    if pattern_by_id(pattern_id).is_none() {
        return Err(format!("pattern_id desconocido: {pattern_id}"));
    }
    let key = match outcome {
        "implemented" | "rejected" | "failed" => outcome,
        other => {
            return Err(format!(
                "outcome inválido: {other} (implemented|rejected|failed)"
            ))
        }
    };
    let path = stats_path(workspace);
    if !write_path_allowed(workspace, &path, allowed_files) {
        return Err(format!(
            "stats_path no está permitido por allowed_files: {}",
            path.display()
        ));
    }
    let mut stats = load_stats(workspace);
    let entry = stats.entry(pattern_id.to_string()).or_insert((0, 0, 0));
    match key {
        "implemented" => entry.0 += 1,
        "rejected" => entry.1 += 1,
        _ => entry.2 += 1,
    }
    let patterns_json: serde_json::Map<String, Value> = stats
        .iter()
        .map(|(k, (i, r, f))| {
            (
                k.clone(),
                json!({"implemented": i, "rejected": r, "failed": f}),
            )
        })
        .collect();
    let payload = json!({
        "schema": "improvement-pattern-stats/v1",
        "updated_at": chrono::Utc::now().to_rfc3339(),
        "patterns": patterns_json,
    });
    if let Some(dir) = path.parent() {
        let _ = fs::create_dir_all(dir);
    }
    fs::write(
        &path,
        serde_json::to_string_pretty(&payload).unwrap_or_default(),
    )
    .map_err(|e| format!("no se pudo escribir stats: {e}"))?;
    Ok(json!({
        "recorded": true,
        "pattern_id": pattern_id,
        "outcome": key,
        "stats_path": path.display().to_string(),
    }))
}

// ─── Scaneo del workspace ──────────────────────────────────────────────

fn collect_source_files(root: &Path, dirs: &[String], max_files: usize) -> Vec<PathBuf> {
    let mut files = Vec::new();
    let skip_dirs: HashSet<&str> = [
        "node_modules",
        "target",
        "dist",
        "build",
        ".git",
        "_attic",
        "__pycache__",
        "coverage",
        "htmlcov",
        "vendor",
        ".next",
        "out",
    ]
    .into_iter()
    .collect();
    for dir in dirs {
        let base = root.join(dir);
        if !base.is_dir() {
            continue;
        }
        for entry in walkdir::WalkDir::new(&base)
            .into_iter()
            .filter_entry(|e| {
                !(e.file_type().is_dir()
                    && e.file_name()
                        .to_str()
                        .map(|n| skip_dirs.contains(n))
                        .unwrap_or(false))
            })
            .filter_map(|e| e.ok())
        {
            if files.len() >= max_files {
                break;
            }
            let p = entry.path();
            if !p.is_file() {
                continue;
            }
            let ext_ok = p
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| SOURCE_EXTS.contains(&e))
                .unwrap_or(false);
            if ext_ok {
                files.push(p.to_path_buf());
            }
        }
        if files.len() >= max_files {
            break;
        }
    }
    files
}

fn is_test_path(rel: &str) -> bool {
    let r = rel.to_lowercase();
    r.contains("/tests/")
        || r.contains("\\tests\\")
        || r.contains("_test.")
        || r.contains(".test.")
        || r.contains(".spec.")
}

struct FileSignals {
    lines: usize,
    deep_nesting: usize,
    unwraps: usize,
    unsafe_count: usize,
    todo_markers: usize,
    pub_fns: usize,
    has_tests: bool,
}

fn analyze_file(_path: &Path, rel: &str, content: &str) -> FileSignals {
    let test_file = is_test_path(rel);
    let mut sig = FileSignals {
        lines: content.lines().count(),
        deep_nesting: 0,
        unwraps: 0,
        unsafe_count: 0,
        todo_markers: 0,
        pub_fns: 0,
        has_tests: test_file,
    };
    let in_test_cfg = Regex::new(r"#\[cfg\(test\)\]").unwrap();
    let mut seen_test_cfg = false;
    for line in content.lines() {
        let trimmed = line.trim_start();
        // TODO/FIXME/HACK viven en comentarios — contarlos ANTES del skip.
        if trimmed.contains("TODO") || trimmed.contains("FIXME") || trimmed.contains("HACK") {
            sig.todo_markers += 1;
        }
        if trimmed.starts_with("//") {
            continue;
        }
        let indent = line.len() - trimmed.len();
        if indent >= DEEP_NEST_THRESHOLD * 4 {
            sig.deep_nesting += 1;
        }
        if trimmed.contains(".unwrap()") || trimmed.contains(".expect(") {
            sig.unwraps += 1;
        }
        if trimmed.contains("unsafe ")
            || trimmed.contains("unsafe{")
            || trimmed.contains("unsafe {")
        {
            sig.unsafe_count += 1;
        }
        if trimmed.contains("todo!") || trimmed.contains("unimplemented!") {
            sig.todo_markers += 1;
        }
        if trimmed.starts_with("pub fn ") || trimmed.starts_with("pub async fn ") {
            sig.pub_fns += 1;
        }
        if in_test_cfg.is_match(trimmed) {
            seen_test_cfg = true;
        }
        if trimmed.starts_with("#") && trimmed.contains("[test]") {
            seen_test_cfg = true;
        }
    }
    if seen_test_cfg {
        sig.has_tests = true;
    }
    sig
}

// ─── Detección de env vars ─────────────────────────────────────────────

fn scan_env_vars(
    root: &Path,
    dirs: &[String],
    max_files: usize,
) -> (HashSet<String>, HashSet<String>) {
    // (usadas_en_codigo, definidas_en_env_example)
    let files = collect_source_files(root, dirs, max_files);
    // Un solo regex con alternativas; el nombre de la var cae en el grupo
    // que matcheó (1=env::var/std::env::var arg, 2=process.env.X,
    // 3=process.env["X"], 4=os.environ).
    let env_var_re = Regex::new(
        r#"(?:std::env::var|env::var)\(\s*["']([A-Z_][A-Z0-9_]*)["']|process\.env\.([A-Z_][A-Z0-9_]*)|process\.env\[\s*["']([A-Z_][A-Z0-9_]*)["']\s*\]|os\.environ(?:\.get)?\(\s*["']([A-Z_][A-Z0-9_]*)["']"#,
    )
    .unwrap();
    let mut used = HashSet::new();
    for f in &files {
        let Ok(content) = fs::read_to_string(f) else {
            continue;
        };
        for cap in env_var_re.captures_iter(&content) {
            for i in 1..=4 {
                if let Some(m) = cap.get(i) {
                    used.insert(m.as_str().to_string());
                }
            }
        }
    }
    let mut defined = HashSet::new();
    for example in [
        ".env.example",
        "server/.env.example",
        "landing-next/.env.example",
    ] {
        let p = root.join(example);
        if let Ok(content) = fs::read_to_string(p) {
            for line in content.lines() {
                let line = line.trim();
                if line.is_empty() || line.starts_with('#') {
                    continue;
                }
                if let Some((k, _)) = line.split_once('=') {
                    let k = k.trim();
                    if !k.is_empty() && k.chars().all(|c| c.is_ascii_uppercase() || c == '_') {
                        defined.insert(k.to_string());
                    }
                }
            }
        }
    }
    (used, defined)
}

// ─── Consumo de reportes previos ───────────────────────────────────────

fn read_latest_report(workspace: &Path, name: &str) -> Option<Value> {
    let dir = workspace.join(REPORTS_DIR);
    let mut files: Vec<PathBuf> = fs::read_dir(&dir)
        .ok()?
        .filter_map(|e| e.ok().map(|x| x.path()))
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.starts_with(name) && n.ends_with(".json"))
                .unwrap_or(false)
        })
        .collect();
    files.sort();
    files.pop().and_then(|p| {
        fs::read_to_string(p)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
    })
}

fn read_fixed_report(workspace: &Path, name: &str) -> Option<Value> {
    fs::read_to_string(workspace.join(REPORTS_DIR).join(name))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
}

// ─── Scoring ───────────────────────────────────────────────────────────

fn effort_weight(effort: &str) -> f64 {
    match effort {
        "S" => 1.0,
        "M" => 0.75,
        _ => 0.5,
    }
}

fn risk_penalty(risk: &str) -> f64 {
    match risk {
        "low" => 1.0,
        "medium" => 0.85,
        _ => 0.7,
    }
}

fn make_proposal(
    pattern: &'static Pattern,
    evidence_count: usize,
    files: Vec<String>,
    evidence: Value,
    stats: &HashMap<String, (u32, u32, u32)>,
) -> Value {
    let evidence_factor = (1.0 + (evidence_count as f64).ln_1p() / 3.0).min(1.5);
    let score = (pattern.impact
        * success_multiplier(stats, pattern.id)
        * effort_weight(pattern.effort)
        * risk_penalty(pattern.risk)
        * evidence_factor)
        .round() as u32;
    let predicted = match pattern.id {
        "deprecated_module_referenced" => format!(
            "Eliminar/migrar {} referencias → -{} imports, -1 módulo duplicado",
            evidence_count, evidence_count
        ),
        "large_file_split" => format!(
            "Dividir {} archivos >800 líneas → menor costo de review/merge",
            evidence_count
        ),
        "deep_nesting_refactor" => format!(
            "{} archivos con nesting profundo → complejidad ciclomática menor",
            evidence_count
        ),
        "unwrap_in_production" => format!(
            "Reemplazar ~{} unwrap/expect/unsafe → menos panic paths",
            evidence_count
        ),
        "todo_fixme_density" => format!(
            "Triar {} archivos con TODO/FIXME → deuda explícita bajo control",
            evidence_count
        ),
        "missing_tests" => format!(
            "Scaffold de tests para {} módulos → cobertura pub fn",
            evidence_count
        ),
        "env_var_undeclared" => format!(
            "Documentar {} env vars → onboarding/deploy sin sorpresas",
            evidence_count
        ),
        "dead_code_action" => format!(
            "Accionar {} veredictos → capacidades wireadas o podadas",
            evidence_count
        ),
        "orphan_module" => format!(
            "Resolver {} módulos huérfanos → wiring u orphan count -N",
            evidence_count
        ),
        "stale_docs" => format!(
            "Actualizar {} docs/learnings → sin drift con el repo",
            evidence_count
        ),
        _ => "Mejora verificable post-ejecución".to_string(),
    };
    json!({
        "id": format!("{}-{}", pattern.id, evidence_count),
        "pattern_id": pattern.id,
        "title": pattern.title,
        "description": pattern.description,
        "score": score,
        "impact": pattern.impact,
        "effort": pattern.effort,
        "risk": pattern.risk,
        "evidence_count": evidence_count,
        "files": files.iter().take(20).cloned().collect::<Vec<_>>(),
        "files_total": files.len(),
        "evidence": evidence,
        "suggested_executor": pattern.executor,
        "predicted_effect": predicted,
        "verify_with": match pattern.id {
            "unwrap_in_production" | "todo_fixme_density" | "deep_nesting_refactor" => "CompilerFixAgent",
            "missing_tests" => "UnitTestAgent",
            "env_var_undeclared" => "EnvMeshAgent",
            "dead_code_action" | "orphan_module" => "SemanticReviewAgent",
            "stale_docs" => "DocFreshnessAgent",
            "deprecated_module_referenced" | "large_file_split" => "PatchAgent",
            _ => "RepoInspectorAgent",
        },
        "record_outcome": format!("POST /api/v1/subagents/execute {{\"agent_name\":\"ImprovementDiscoveryAgent\",\"parameters\":{{\"mode\":\"record_outcome\",\"pattern_id\":\"{}\",\"outcome\":\"implemented|rejected|failed\"}}}}", pattern.id),
    })
}

// ─── Cognitive Discovery v2 (cross-domain patterns → business cases) ───

/// Feature/Capability detectada en el código
#[derive(Debug, Clone)]
struct CognitiveFeature {
    name: String,
    domain: String,          // rust-sidecar, server, landing-next, etc.
    kind: String,            // endpoint, sidecar, component, service
    path: String,
    has_consumer: bool,      // ¿tiene UI o caller?
    has_tests: bool,
    description: String,
    /// Señales de negocio inferidas por keywords (sin LLM):
    /// "monetization:billing", "traction:auth", "cost:llm", "risk:kyc", ...
    business_signals: Vec<String>,
}

/// Gap detectado entre features
#[derive(Debug, Clone)]
struct CognitiveGap {
    feature: CognitiveFeature,
    gap_type: String,        // no_consumer, no_tests, no_docs, no_billing
    severity: String,        // low, medium, high
    opportunity_hint: String,
}

/// Pattern cross-domain (correlación entre features de dominios distintos)
#[derive(Debug, Clone)]
struct CognitivePattern {
    feature1: CognitiveFeature,
    feature2: CognitiveFeature,
    similarity_score: f64,   // 0.0 - 1.0 (name + path + business signals)
    correlation_type: String, // backend-frontend, api-ui, cross-domain
    opportunity_hint: String,
}

/// Opportunity candidate para el portfolio
#[derive(Debug, Clone)]
struct CognitiveOpportunity {
    title: String,
    description: String,
    /// Business case concreto: qué capacidad se habilita y para quién.
    business_case: String,
    pattern: CognitivePattern,
    /// Oportunidad real del portfolio (`.harness/strategy/portfolio.json`)
    /// cuando el match_terms matchea — None si es oportunidad nueva.
    portfolio_opportunity_id: Option<String>,
    portfolio_opportunity_title: Option<String>,
    /// Axes 0-5 del portfolio si hubo match; si no, scores heurísticos.
    revenue_potential: f64,
    traction_potential: f64,
    funding_alignment: f64,
    tech_debt_reduction: f64,
    strategic_score: f64,    // weighted score 0-100 (portfolio o heurístico)
    evidence_level: String,  // observed, inferred, proposed, validated
    invariant_violations: Vec<String>,
    next_step: String,       // human_review, auto_implement, park
    /// Queries sugeridas para ContextBrokerAgent (web research).
    market_research_queries: Vec<String>,
    /// Snippets de market research si `market_research=true` y el broker respondió.
    market_evidence: Vec<String>,
}

/// Keywords → señales de negocio. Cada match produce un tag
/// "<eje>:<keyword>" que alimenta similarity y scoring.
const BUSINESS_SIGNAL_KEYWORDS: &[(&str, &str)] = &[
    // monetization — revenue directo
    ("billing", "monetization"), ("payment", "monetization"),
    ("checkout", "monetization"), ("mercadopago", "monetization"),
    ("stripe", "monetization"), ("pricing", "monetization"),
    ("subscription", "monetization"), ("wallet", "monetization"),
    ("invoice", "monetization"), ("revenue", "monetization"),
    ("monetiz", "monetization"), ("paywall", "monetization"),
    // traction — adopción/crecimiento
    ("auth", "traction"), ("user", "traction"), ("onboarding", "traction"),
    ("referral", "traction"), ("invite", "traction"), ("viral", "traction"),
    ("growth", "traction"), ("activation", "traction"), ("retention", "traction"),
    ("dashboard", "traction"), ("profile", "traction"), ("session", "traction"),
    // cost — infra/recurso consumido
    ("redis", "cost"), ("cache", "cost"), ("llm", "cost"), ("ollama", "cost"),
    ("embedding", "cost"), ("media", "cost"), ("video", "cost"),
    ("image", "cost"), ("storage", "cost"), ("bandwidth", "cost"),
    ("compute", "cost"), ("gpu", "cost"), ("cron", "cost"), ("queue", "cost"),
    // risk — seguridad/cumplimiento
    ("security", "risk"), ("kyc", "risk"), ("aml", "risk"),
    ("fraud", "risk"), ("compliance", "risk"), ("encrypt", "risk"),
    ("privacy", "risk"), ("audit", "risk"), ("guardian", "risk"),
    ("sentry", "risk"), ("rate_limit", "risk"),
];

fn detect_business_signals(name: &str, path: &str, content_head: &str) -> Vec<String> {
    let haystack = format!("{} {} {}", name.to_lowercase(), path.to_lowercase(), content_head.to_lowercase());
    let mut signals = Vec::new();
    for (keyword, axis) in BUSINESS_SIGNAL_KEYWORDS {
        if haystack.contains(keyword) {
            signals.push(format!("{}:{}", axis, keyword));
        }
    }
    signals.sort();
    signals.dedup();
    signals
}

/// Tokens de una cadena (split por no-alfanuméricos, sin stopwords triviales).
fn token_set(s: &str) -> HashSet<String> {
    s.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| t.len() > 1)
        .map(String::from)
        .collect()
}

/// Similarity Jaccard entre dos sets de tokens.
fn jaccard(a: &HashSet<String>, b: &HashSet<String>) -> f64 {
    if a.is_empty() || b.is_empty() {
        return 0.0;
    }
    let inter = a.intersection(b).count() as f64;
    let union = a.union(b).count() as f64;
    if union > 0.0 { inter / union } else { 0.0 }
}

/// Path tokens: directorios del path (sin el filename) — captura el
/// "dónde vive" el feature (routes/, components/, sidecars/).
fn path_tokens(path: &str) -> HashSet<String> {
    Path::new(path)
        .parent()
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .unwrap_or_default()
        .split('/')
        .filter(|s| !s.is_empty() && *s != ".")
        .flat_map(|seg| token_set(seg))
        .collect()
}

fn scan_cognitive_features(workspace: &Path, dirs: &[String], max_files: usize) -> Vec<CognitiveFeature> {
    let mut features = Vec::new();
    // Reparto equitativo por directorio: sin esto, un dir enorme
    // (ej. rust-sidecar/src con miles de archivos) consume todo
    // max_files y los demás dominios nunca se escanean → 0 patrones
    // cross-domain. Floor de 50 para dirs chicos.
    let per_dir = (max_files / dirs.len().max(1)).max(50);
    for dir in dirs {
        let files = collect_source_files(workspace, &[dir.clone()], per_dir);
        for file in files.iter().take(200) { // límite por dir para performance
        let Ok(content) = fs::read_to_string(file) else { continue };
        let rel = file.strip_prefix(workspace).unwrap_or(file).to_string_lossy().replace('\\', "/");
        // Head del contenido para signals (barato: primeros 4KB).
        let content_head: String = content.chars().take(4096).collect();

        // Detectar endpoints (Express routes)
        if rel.contains("server/routes/") && rel.ends_with(".ts") {
            if content.contains("router.") || content.contains("app.") {
                let name = file.file_stem().and_then(|s| s.to_str()).unwrap_or("unknown");
                features.push(CognitiveFeature {
                    name: name.to_string(),
                    domain: "server".to_string(),
                    kind: "endpoint".to_string(),
                    path: rel.clone(),
                    has_consumer: content.contains("frontend") || content.contains("landing"),
                    has_tests: content.contains("test") || content.contains("spec"),
                    description: format!("API endpoint: {}", name),
                    business_signals: detect_business_signals(name, &rel, &content_head),
                });
            }
        }

        // Detectar sidecars (Rust)
        if rel.contains("rust-") && rel.contains("/src/") && rel.ends_with(".rs") {
            if content.contains("axum::Router") || content.contains("actix_web") || content.contains("warp::") {
                let name = file.file_stem().and_then(|s| s.to_str()).unwrap_or("unknown");
                features.push(CognitiveFeature {
                    name: name.to_string(),
                    domain: "rust-sidecar".to_string(),
                    kind: "sidecar".to_string(),
                    path: rel.clone(),
                    has_consumer: content.contains("client") || content.contains("proxy"),
                    has_tests: content.contains("#[cfg(test)]") || content.contains("#[test]"),
                    description: format!("Rust sidecar: {}", name),
                    business_signals: detect_business_signals(name, &rel, &content_head),
                });
            }
        }

        // Detectar componentes Next.js
        if rel.contains("landing-next/src/components/") && rel.ends_with(".tsx") {
            let name = file.file_stem().and_then(|s| s.to_str()).unwrap_or("unknown");
            features.push(CognitiveFeature {
                name: name.to_string(),
                domain: "landing-next".to_string(),
                kind: "component".to_string(),
                path: rel.clone(),
                has_consumer: content.contains("import") || content.contains("export default"),
                has_tests: content.contains("test") || content.contains("spec"),
                description: format!("React component: {}", name),
                business_signals: detect_business_signals(name, &rel, &content_head),
            });
        }
        }
    }

    features
}

fn detect_cognitive_gaps(features: &[CognitiveFeature]) -> Vec<CognitiveGap> {
    let mut gaps = Vec::new();
    
    for feature in features {
        // Gap: feature sin consumer (capability huérfana)
        if !feature.has_consumer && feature.kind == "sidecar" {
            gaps.push(CognitiveGap {
                feature: feature.clone(),
                gap_type: "no_consumer".to_string(),
                severity: "medium".to_string(),
                opportunity_hint: format!("Wire {} to frontend or deprecate", feature.name),
            });
        }
        
        // Gap: endpoint sin tests
        if !feature.has_tests && feature.kind == "endpoint" {
            gaps.push(CognitiveGap {
                feature: feature.clone(),
                gap_type: "no_tests".to_string(),
                severity: "low".to_string(),
                opportunity_hint: format!("Add tests for {}", feature.name),
            });
        }
        
        // Gap: component sin uso
        if !feature.has_consumer && feature.kind == "component" {
            gaps.push(CognitiveGap {
                feature: feature.clone(),
                gap_type: "no_consumer".to_string(),
                severity: "low".to_string(),
                opportunity_hint: format!("Use {} or remove", feature.name),
            });
        }
    }
    
    gaps
}

/// Cosine similarity entre dos vectores f32 (0.0 si dims difieren).
fn cosine_sim(a: &[f32], b: &[f32]) -> f64 {
    let n = a.len().min(b.len());
    if n == 0 {
        return 0.0;
    }
    let (mut dot, mut na, mut nb) = (0.0f64, 0.0f64, 0.0f64);
    for i in 0..n {
        dot += a[i] as f64 * b[i] as f64;
        na += a[i] as f64 * a[i] as f64;
        nb += b[i] as f64 * b[i] as f64;
    }
    if na == 0.0 || nb == 0.0 {
        0.0
    } else {
        (dot / (na.sqrt() * nb.sqrt())).clamp(-1.0, 1.0)
    }
}

/// Texto representativo de un feature para embedding semántico.
fn feature_embed_text(f: &CognitiveFeature) -> String {
    format!(
        "{} {} {} {} {}",
        f.name, f.domain, f.kind, f.description, f.business_signals.join(" ")
    )
}

/// Embeddings semánticos best-effort via Ollama-compatible /api/embed
/// (rust-llm-sidecar :8092, modelo nomic-embed-text). Devuelve None si
/// el servicio no responde — el caller degrada a similarity compuesta.
async fn embed_features(features: &[CognitiveFeature], timeout_secs: u64) -> Option<Vec<Vec<f32>>> {
    if features.is_empty() {
        return None;
    }
    let base_url = std::env::var("BYEBUT_LLM_URL")
        .or_else(|_| std::env::var("BYEBUT_OLLAMA_URL"))
        .or_else(|_| std::env::var("OLLAMA_URL"))
        .unwrap_or_else(|_| "http://127.0.0.1:8092".to_string());
    let model = std::env::var("BYEBUT_EMBED_MODEL")
        .unwrap_or_else(|_| "nomic-embed-text:latest".to_string());
    let texts: Vec<String> = features.iter().map(feature_embed_text).collect();
    // Batch único — /api/embed acepta listas. Timeout propio (default
    // 60s, param embed_timeout_secs): el endpoint puede colgar si el
    // modelo no está servido — mejor degradar a léxico que esperar 300s.
    let timeout_secs = if timeout_secs > 0 {
        timeout_secs
    } else {
        60
    };
    let embed_call = rust_shared_modules::llm::canonical_rag::ollama_embed(
        &base_url, &model, &texts,
    );
    match tokio::time::timeout(
        std::time::Duration::from_secs(timeout_secs),
        embed_call,
    )
    .await
    {
        Ok(Ok(v)) if v.len() == features.len() => Some(v),
        _ => None, // timeout, error HTTP, o count mismatch → degradar
    }
}

fn detect_cross_domain_patterns(
    features: &[CognitiveFeature],
    embeddings: Option<&[Vec<f32>]>,
) -> Vec<CognitivePattern> {
    let mut patterns = Vec::new();
    // Precomputar tokens por feature (name + path + business signals).
    let token_cache: Vec<(HashSet<String>, HashSet<String>, HashSet<String>)> = features
        .iter()
        .map(|f| {
            let mut combined = token_set(&f.name);
            combined.extend(token_set(&f.domain));
            combined.extend(token_set(&f.kind));
            (token_set(&f.name), path_tokens(&f.path), combined)
        })
        .collect();
    let signal_sets: Vec<HashSet<String>> = features
        .iter()
        .map(|f| f.business_signals.iter().cloned().collect())
        .collect();

    for (i, f1) in features.iter().enumerate() {
        for (j, f2) in features.iter().enumerate().skip(i + 1) {
            // Skip same domain
            if f1.domain == f2.domain {
                continue;
            }

            // Similarity compuesta: name (40%) + path (30%) + business
            // signals (30%). Con embeddings semánticos el coseno actúa
            // como bonus no-destructivo: nunca diluye el score léxico,
            // solo suma cuando la evidencia semántica lo supera.
            let name_sim = jaccard(&token_cache[i].0, &token_cache[j].0);
            let path_sim = jaccard(&token_cache[i].1, &token_cache[j].1);
            let signal_sim = jaccard(&signal_sets[i], &signal_sets[j]);
            let lexical = name_sim * 0.4 + path_sim * 0.3 + signal_sim * 0.3;
            let mut similarity = match embeddings {
                Some(embs) => {
                    let cos = cosine_sim(&embs[i], &embs[j]);
                    let cos_norm = ((cos + 1.0) / 2.0).clamp(0.0, 1.0);
                    lexical + 0.4 * (cos_norm - lexical).max(0.0)
                }
                None => lexical,
            };

            // Bonus por kinds complementarios (capability chain real).
            let k1 = f1.kind.as_str();
            let k2 = f2.kind.as_str();
            let complementary = (k1 == "sidecar" && (k2 == "endpoint" || k2 == "component"))
                || (k1 == "endpoint" && k2 == "component")
                || (k2 == "sidecar" && (k1 == "endpoint" || k1 == "component"))
                || (k2 == "endpoint" && k1 == "component");
            if complementary {
                similarity += 0.1;
            }
            // Penalización: mismo kind en dominios distintos suele ser
            // duplicación, no complementariedad.
            if f1.kind == f2.kind {
                similarity *= 0.8;
            }
            let similarity = similarity.min(1.0);

            if similarity > 0.25 { // threshold
                // Determine correlation type
                let correlation_type = if f1.kind == "sidecar" && f2.kind == "endpoint" {
                    "backend-frontend".to_string()
                } else if f1.kind == "endpoint" && f2.kind == "component" {
                    "api-ui".to_string()
                } else {
                    "cross-domain".to_string()
                };

                patterns.push(CognitivePattern {
                    feature1: f1.clone(),
                    feature2: f2.clone(),
                    similarity_score: similarity,
                    correlation_type,
                    opportunity_hint: format!("Connect {} ({}) with {} ({})", f1.name, f1.domain, f2.name, f2.domain),
                });
            }
        }
    }

    patterns.sort_by(|a, b| b.similarity_score.partial_cmp(&a.similarity_score).unwrap_or(std::cmp::Ordering::Equal));
    patterns.truncate(30);
    patterns
}

/// Genera queries de market research para un opportunity.
fn market_research_queries(pattern: &CognitivePattern) -> Vec<String> {
    let mut terms: Vec<String> = pattern
        .feature1
        .business_signals
        .iter()
        .chain(pattern.feature2.business_signals.iter())
        .filter_map(|s| s.split(':').nth(1).map(String::from))
        .collect();
    terms.sort();
    terms.dedup();
    terms.truncate(3);
    let mut queries = Vec::new();
    if !terms.is_empty() {
        queries.push(format!(
            "{} platform integration best practices {}",
            pattern.feature1.domain, terms.join(" ")
        ));
    }
    queries.push(format!(
        "{} {} {} market opportunity",
        pattern.feature1.name, pattern.feature2.name, pattern.correlation_type
    ));
    queries.truncate(2);
    queries
}

/// Business case concreto: traduce el patrón técnico a valor de negocio.
fn build_business_case(pattern: &CognitivePattern, portfolio_title: Option<&str>) -> String {
    let f1 = &pattern.feature1;
    let f2 = &pattern.feature2;
    let axis_hint = |f: &CognitiveFeature| -> &'static str {
        if f.business_signals.iter().any(|s| s.starts_with("monetization:")) {
            "monetización directa"
        } else if f.business_signals.iter().any(|s| s.starts_with("traction:")) {
            "tracción/adopción"
        } else if f.business_signals.iter().any(|s| s.starts_with("risk:")) {
            "reducción de riesgo"
        } else {
            "capacidades habilitadas"
        }
    };
    match portfolio_title {
        Some(title) => format!(
            "Avanzar '{}' conectando {} ({}, {}) con {} ({}, {}) — habilita {} + {}.",
            title, f1.name, f1.domain, f1.kind, f2.name, f2.domain, f2.kind,
            axis_hint(f1), axis_hint(f2)
        ),
        None => format!(
            "Conectar {} ({}, {}) con {} ({}, {}) para habilitar {} — caso: {}.",
            f1.name, f1.domain, f1.kind, f2.name, f2.domain, f2.kind,
            axis_hint(f1), pattern.opportunity_hint
        ),
    }
}

fn score_cognitive_opportunity(
    pattern: &CognitivePattern,
    gaps: &[CognitiveGap],
    gate: Option<&super::strategy_gate::StrategyGate>,
) -> CognitiveOpportunity {
    // ── Portfolio match: mapear el par de features a oportunidades
    // reales de .harness/strategy/portfolio.json via match_terms.
    let haystack = format!(
        "{} {} {} {} {}",
        pattern.feature1.name, pattern.feature1.path,
        pattern.feature2.name, pattern.feature2.path,
        pattern.feature1.business_signals.join(" ")
    )
    .to_lowercase();
    let assessment = gate.map(|g| {
        g.assess(
            "cognitive_discovery",
            "ImprovementDiscoveryAgent",
            Some(&haystack),
        )
    });
    let portfolio_match = assessment
        .as_ref()
        .filter(|a| a.opportunity_id.is_some());

    let (revenue_potential, traction_potential, funding_alignment, tech_debt_reduction, strategic_score) =
        if let Some(assessment) = portfolio_match {
            // Usar los axes reales del portfolio para la oportunidad matcheada.
            let opp = gate
                .and_then(|g| g.opportunity_by_id(assessment.opportunity_id.as_deref().unwrap_or("")))
                .and_then(|o| o.axes.as_ref());
            if let Some(axes) = opp {
                (
                    axes.revenue as f64,
                    axes.traction as f64,
                    axes.funding as f64,
                    axes.debt as f64,
                    assessment.weighted_score,
                )
            } else {
                heuristic_axes(pattern, gaps)
            }
        } else {
            heuristic_axes(pattern, gaps)
        };

    let portfolio_opportunity_id = portfolio_match
        .and_then(|a| a.opportunity_id.clone());
    let portfolio_opportunity_title = portfolio_match
        .and_then(|a| a.opportunity_title.clone());

    // Evidence level: portfolio match sube la evidencia un nivel.
    let base_evidence = if pattern.similarity_score > 0.6 {
        "inferred"
    } else if pattern.similarity_score > 0.4 {
        "proposed"
    } else {
        "proposed"
    };
    let evidence_level = if portfolio_match.is_some() {
        if base_evidence == "inferred" { "observed" } else { "inferred" }
    } else {
        base_evidence
    };

    // Invariant violations (simplified)
    let mut invariant_violations = Vec::new();
    if pattern.feature1.domain == "rust-sidecar" && pattern.feature2.domain == "landing-next" {
        invariant_violations.push("Requires API gateway for secure communication".to_string());
    }

    let business_case = build_business_case(
        pattern,
        portfolio_opportunity_title.as_deref(),
    );
    let title = match &portfolio_opportunity_title {
        Some(t) => format!("{}: {} ↔ {}", t, pattern.feature1.name, pattern.feature2.name),
        None => format!("{} ↔ {} {}", pattern.feature1.name, pattern.feature2.name, pattern.correlation_type),
    };

    CognitiveOpportunity {
        title,
        description: pattern.opportunity_hint.clone(),
        business_case,
        pattern: pattern.clone(),
        portfolio_opportunity_id,
        portfolio_opportunity_title,
        revenue_potential,
        traction_potential,
        funding_alignment,
        tech_debt_reduction,
        strategic_score,
        evidence_level: evidence_level.to_string(),
        invariant_violations,
        next_step: if strategic_score > 70.0 { "human_review" } else { "park" }.to_string(),
        market_research_queries: market_research_queries(pattern),
        market_evidence: Vec::new(),
    }
}

/// Scoring heurístico cuando no hay match en el portfolio.
/// Usa business signals para ponderar revenue/traction/risk.
fn heuristic_axes(
    pattern: &CognitivePattern,
    gaps: &[CognitiveGap],
) -> (f64, f64, f64, f64, f64) {
    let has_monetization = pattern
        .feature1
        .business_signals
        .iter()
        .chain(pattern.feature2.business_signals.iter())
        .any(|s| s.starts_with("monetization:"));
    let has_traction = pattern
        .feature1
        .business_signals
        .iter()
        .chain(pattern.feature2.business_signals.iter())
        .any(|s| s.starts_with("traction:"));
    let has_risk = pattern
        .feature1
        .business_signals
        .iter()
        .chain(pattern.feature2.business_signals.iter())
        .any(|s| s.starts_with("risk:"));

    let revenue_potential = if has_monetization { 4.5 } else if pattern.correlation_type == "backend-frontend" { 4.0 } else { 3.0 };
    let traction_potential = if has_traction { 4.5 } else if pattern.feature1.has_consumer || pattern.feature2.has_consumer { 4.0 } else { 2.0 };
    let funding_alignment = if has_risk { 4.0 } else { 3.0 };
    let tech_debt_reduction = if gaps.iter().any(|g| g.feature.name == pattern.feature1.name || g.feature.name == pattern.feature2.name) { 3.0 } else { 4.0 };

    let strategic_score = (revenue_potential * 30.0 + traction_potential * 25.0 + funding_alignment * 25.0 + tech_debt_reduction * 20.0) / 5.0;
    (revenue_potential, traction_potential, funding_alignment, tech_debt_reduction, strategic_score)
}

/// Market research best-effort via ContextBrokerAgent (:8084 self-call).
/// Solo corre si `market_research=true` en params y para top-N opps.
/// Nunca falla el task — degrada a queries sugeridas.
async fn enrich_with_market_research(
    opportunities: &mut [CognitiveOpportunity],
    top_n: usize,
    timeout_secs: u64,
) {
    let base_url = std::env::var("BYEBUT_SIDECAR_URL")
        .or_else(|_| std::env::var("SIDECAR_URL"))
        .unwrap_or_else(|_| "http://127.0.0.1:8084".to_string());
    let api_key = std::env::var("SIDECAR_API_KEY").unwrap_or_default();
    // VC de servicio para self-calls en modo enforce
    // (BYEBUT_AGENT_VC_MODE=enforce): emitir uno con scope
    // subagents:execute y guardarlo en .env como
    // BYEBUT_COGNITIVE_VC — sin él los self-calls devuelven
    // agent_vc_required y market_evidence queda vacío (degrada a
    // market_research_queries, nunca rompe el task).
    let service_vc = std::env::var("BYEBUT_COGNITIVE_VC")
        .or_else(|_| std::env::var("BYEBUT_AGENT_VC"))
        .unwrap_or_default();
    let client = match reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .build()
    {
        Ok(c) => c,
        Err(_) => return,
    };

    for opp in opportunities.iter_mut().take(top_n) {
        for query in opp.market_research_queries.clone() {
            let body = json!({
                "agent_name": "ContextBrokerAgent",
                "task_type": "research",
                "parameters": { "query": query, "k": 3, "web": true, "semantic": false }
            });
            let mut req = client
                .post(format!("{}/api/v1/subagents/execute", base_url.trim_end_matches('/')))
                .json(&body);
            if !api_key.is_empty() {
                req = req.header("X-Sidecar-Key", api_key.clone());
            }
            if !service_vc.is_empty() {
                req = req.header("x-agent-vc", service_vc.clone());
            }
            let resp = match req.send().await {
                Ok(r) => r,
                Err(e) => {
                    tracing::warn!(
                        "[cognitive] market_research request failed: {}",
                        e
                    );
                    continue;
                }
            };
            let status = resp.status();
            let Ok(json) = resp.json::<Value>().await else {
                tracing::warn!(
                    "[cognitive] market_research non-JSON response status={}",
                    status
                );
                continue;
            };
            // Extraer snippets de evidencia del resultado del broker.
            if let Some(result) = json.get("result") {
                let snippets = extract_broker_snippets(result);
                tracing::info!(
                    "[cognitive] market_research status={} success={} snippets={} keys={:?}",
                    status,
                    json.get("success").and_then(|v| v.as_bool()).unwrap_or(false),
                    snippets.len(),
                    result.as_object().map(|o| o.keys().cloned().collect::<Vec<_>>()),
                );
                opp.market_evidence.extend(snippets);
                opp.market_evidence.truncate(6);
                if !opp.market_evidence.is_empty() {
                    break; // una query con evidencia alcanza por opp
                }
            } else {
                tracing::warn!(
                    "[cognitive] market_research status={} sin result: {}",
                    status,
                    json.get("error").and_then(|v| v.as_str()).unwrap_or("?")
                );
            }
        }
    }
}

/// Extrae snippets de evidencia del resultado de ContextBrokerAgent.
/// Estructura real observada: `canonical.examples[]` ({query, output,
/// domain}), `context`/`assembled_context` (strings formateados).
fn extract_broker_snippets(result: &Value) -> Vec<String> {
    let mut out = Vec::new();

    // 1. Ejemplos canónicos recuperados por el broker (los más útiles:
    //    son learnings reales del swarm sobre el dominio consultado).
    if let Some(examples) = result
        .get("canonical")
        .and_then(|c| c.get("examples"))
        .and_then(|v| v.as_array())
    {
        for ex in examples.iter().take(3) {
            let q = ex.get("query").and_then(|v| v.as_str()).unwrap_or("");
            let o = ex.get("output").and_then(|v| v.as_str()).unwrap_or("");
            let domain = ex.get("domain").and_then(|v| v.as_str()).unwrap_or("");
            if !q.is_empty() || !o.is_empty() {
                out.push(format!(
                    "[{}] Q: {} → A: {}",
                    domain,
                    q.chars().take(120).collect::<String>(),
                    o.chars().take(180).collect::<String>()
                ));
            }
        }
    }

    // 2. Contexto ensamblado (string) — primeras líneas como evidencia.
    if out.is_empty() {
        for key in ["assembled_context", "context"] {
            if let Some(text) = result.get(key).and_then(|v| v.as_str()) {
                for line in text.lines().take(4) {
                    let t = line.trim();
                    if t.len() > 40 {
                        out.push(t.chars().take(300).collect());
                    }
                }
                if !out.is_empty() {
                    break;
                }
            }
        }
    }

    // 3. Fallback: arrays de items genéricos.
    if out.is_empty() {
        for key in ["evidence", "items", "results"] {
            if let Some(items) = result.get(key).and_then(|v| v.as_array()) {
                for item in items.iter().take(3) {
                    if let Some(text) = item
                        .get("text")
                        .or_else(|| item.get("content"))
                        .or_else(|| item.get("snippet"))
                        .and_then(|v| v.as_str())
                    {
                        let trimmed: String = text.chars().take(300).collect();
                        if !trimmed.is_empty() {
                            out.push(trimmed);
                        }
                    }
                }
                if !out.is_empty() {
                    break;
                }
            }
        }
    }

    out
}

// ─── Agente ────────────────────────────────────────────────────────────

pub struct ImprovementDiscoveryAgent;

#[async_trait]
impl Subagent for ImprovementDiscoveryAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let workspace = workspace_root();
        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("scan")
            .to_string();

        // mode=catalog: solo el catálogo + stats, sin scan.
        if mode == "catalog" {
            let stats = load_stats(&workspace);
            let catalog: Vec<Value> = PATTERNS
                .iter()
                .map(|p| {
                    json!({
                        "id": p.id,
                        "title": p.title,
                        "impact": p.impact,
                        "effort": p.effort,
                        "risk": p.risk,
                        "executor": p.executor,
                        "success_rate": success_multiplier(&stats, p.id),
                        "history": stats.get(p.id),
                    })
                })
                .collect();
            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                json!({"catalog": catalog, "patterns": PATTERNS.len()}),
                start.elapsed().as_millis() as u64,
            );
        }

        // mode=record_outcome: aprendizaje — registrar resultado de una
        // propuesta previa para ponderar el ranking futuro.
        if mode == "record_outcome" {
            let pattern_id = task
                .parameters
                .get("pattern_id")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let outcome = task
                .parameters
                .get("outcome")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let allowed_files = task_allowed_files(task);
            return match record_outcome(
                &workspace,
                pattern_id,
                outcome,
                allowed_files.as_deref(),
            ) {
                Ok(v) => SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    v,
                    start.elapsed().as_millis() as u64,
                ),
                Err(e) => SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    e,
                    start.elapsed().as_millis() as u64,
                ),
            };
        }

        // mode=cognitive_discovery: cross-domain pattern discovery → opportunities
        if mode == "cognitive_discovery" {
            let max_files = param_usize(
                task,
                "max_files",
                env_usize("IMPROVEMENT_MAX_FILES", DEFAULT_MAX_FILES),
            );
            let max_proposals = param_usize(
                task,
                "max_proposals",
                env_usize("IMPROVEMENT_MAX_PROPOSALS", DEFAULT_MAX_PROPOSALS),
            );
            let dirs: Vec<String> = task
                .parameters
                .get("dirs")
                .and_then(|v| v.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|v| v.as_str().map(String::from))
                        .collect()
                })
                .unwrap_or_else(|| DEFAULT_SCAN_DIRS.iter().map(|s| s.to_string()).collect());

            // 1. Scan features
            let features = scan_cognitive_features(&workspace, &dirs, max_files);

            // 2. Detect gaps
            let gaps = detect_cognitive_gaps(&features);

            // 3. Detect cross-domain patterns (embeddings semánticos
            //    opt-in via semantic_embeddings=true — batch /api/embed
            //    en :8092, degrada a léxico si el servicio no responde).
            let semantic_embeddings = param_bool(task, "semantic_embeddings", false);
            let embed_timeout = param_usize(task, "embed_timeout_secs", 60) as u64;
            let embeddings = if semantic_embeddings {
                embed_features(&features, embed_timeout).await
            } else {
                None
            };
            let patterns = detect_cross_domain_patterns(&features, embeddings.as_deref());

            // 4. Load strategy portfolio (best-effort: si no carga, scoring heurístico)
            let gate = super::strategy_gate::StrategyGate::load().ok();

            // 5. Generate opportunity candidates
            let mut opportunities: Vec<CognitiveOpportunity> = patterns
                .iter()
                .map(|p| score_cognitive_opportunity(p, &gaps, gate.as_ref()))
                .collect();

            // 6. Sort by strategic score
            opportunities.sort_by(|a, b| b.strategic_score.partial_cmp(&a.strategic_score).unwrap_or(std::cmp::Ordering::Equal));

            // 6b. Dedup por portfolio_opportunity_id: muchos pares de
            // features pueden mapear a la misma oportunidad del
            // portfolio — quedarse con el de mayor similarity.
            let mut seen_portfolio: HashSet<String> = HashSet::new();
            opportunities.retain(|o| {
                match &o.portfolio_opportunity_id {
                    Some(id) => seen_portfolio.insert(id.clone()),
                    None => true, // oportunidades nuevas siempre pasan
                }
            });
            opportunities.truncate(max_proposals);

            // 7. Market research opcional via ContextBrokerAgent (best-effort).
            let market_research = param_bool(task, "market_research", false);
            if market_research {
                let timeout = param_usize(task, "market_research_timeout_secs", 15) as u64;
                let top_n = param_usize(task, "market_research_top_n", 3);
                enrich_with_market_research(&mut opportunities, top_n, timeout).await;
            }
            
            // 6. Generate report
            let ts = chrono::Utc::now().to_rfc3339();
            let out = json!({
                "schema": "cognitive-discovery/v1",
                "generated_at": ts,
                "agent": "ImprovementDiscoveryAgent",
                "mode": "cognitive_discovery",
                "method": "cross-domain pattern detection (name+path+business signals) + portfolio scoring real + market research opcional",
                "portfolio_loaded": gate.is_some(),
                "features_scanned": features.len(),
                "gaps_detected": gaps.len(),
                "patterns_found": patterns.len(),
                "opportunities_total": opportunities.len(),
                "opportunities": opportunities.iter().map(|o| json!({
                    "title": o.title,
                    "description": o.description,
                    "business_case": o.business_case,
                    "strategic_score": o.strategic_score,
                    "revenue_potential": o.revenue_potential,
                    "traction_potential": o.traction_potential,
                    "funding_alignment": o.funding_alignment,
                    "tech_debt_reduction": o.tech_debt_reduction,
                    "evidence_level": o.evidence_level,
                    "invariant_violations": o.invariant_violations,
                    "next_step": o.next_step,
                    "portfolio_opportunity_id": o.portfolio_opportunity_id,
                    "portfolio_opportunity_title": o.portfolio_opportunity_title,
                    "market_research_queries": o.market_research_queries,
                    "market_evidence": o.market_evidence,
                    "pattern": {
                        "feature1": {
                            "name": o.pattern.feature1.name,
                            "domain": o.pattern.feature1.domain,
                            "kind": o.pattern.feature1.kind,
                            "path": o.pattern.feature1.path,
                            "business_signals": o.pattern.feature1.business_signals,
                        },
                        "feature2": {
                            "name": o.pattern.feature2.name,
                            "domain": o.pattern.feature2.domain,
                            "kind": o.pattern.feature2.kind,
                            "path": o.pattern.feature2.path,
                            "business_signals": o.pattern.feature2.business_signals,
                        },
                        "similarity_score": o.pattern.similarity_score,
                        "correlation_type": o.pattern.correlation_type,
                    }
                })).collect::<Vec<_>>(),
                "gaps_summary": gaps.iter().take(50).map(|g| json!({
                    "feature": g.feature.name,
                    "domain": g.feature.domain,
                    "kind": g.feature.kind,
                    "gap_type": g.gap_type,
                    "severity": g.severity,
                    "opportunity_hint": g.opportunity_hint,
                })).collect::<Vec<_>>(),
                "predictor_hint": "Cada opportunity top lleva strategic_score + evidence_level + business_case: human_review_required para scores >70, park para <70. portfolio_opportunity_id != null = match real con .harness/strategy/portfolio.json.",
            });

            let stamp = ts.replace([':', '.'], "-");
            let allowed_files = task_allowed_files(task);
            let report_paths = match scan_report_paths(&workspace, &stamp, allowed_files.as_deref()) {
                Ok(paths) => paths,
                Err(error) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        error,
                        start.elapsed().as_millis() as u64,
                    );
                }
            };
            let reports_dir = workspace.join(REPORTS_DIR);
            if let Err(error) = fs::create_dir_all(&reports_dir) {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("No se pudo crear reports/: {error}"),
                    start.elapsed().as_millis() as u64,
                );
            }
            let serialized = match serde_json::to_string_pretty(&out) {
                Ok(serialized) => serialized,
                Err(error) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        format!("No se pudo serializar el reporte: {error}"),
                        start.elapsed().as_millis() as u64,
                    );
                }
            };
            for report_path in report_paths {
                if let Err(error) = fs::write(&report_path, &serialized) {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        format!("No se pudo escribir {}: {error}", report_path.display()),
                        start.elapsed().as_millis() as u64,
                    );
                }
            }

            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                json!({
                    "features_scanned": features.len(),
                    "gaps_detected": gaps.len(),
                    "patterns_found": patterns.len(),
                    "opportunities_total": opportunities.len(),
                    "top_opportunities": opportunities.iter().take(10).map(|o| json!({
                        "title": o.title,
                        "business_case": o.business_case,
                        "strategic_score": o.strategic_score,
                        "evidence_level": o.evidence_level,
                        "next_step": o.next_step,
                        "portfolio_opportunity_id": o.portfolio_opportunity_id,
                        "market_evidence_count": o.market_evidence.len(),
                    })).collect::<Vec<_>>(),
                    "report": "reports/improvements-latest.json",
                }),
                start.elapsed().as_millis() as u64,
            );
        }

        // ── mode=scan (default): señales → propuestas rankeadas ──
        let max_files = param_usize(
            task,
            "max_files",
            env_usize("IMPROVEMENT_MAX_FILES", DEFAULT_MAX_FILES),
        );
        let max_proposals = param_usize(
            task,
            "max_proposals",
            env_usize("IMPROVEMENT_MAX_PROPOSALS", DEFAULT_MAX_PROPOSALS),
        );
        let min_score = task
            .parameters
            .get("min_score")
            .and_then(|v| v.as_u64())
            .unwrap_or(0) as u32;
        let include_reports = param_bool(task, "include_reports", true);
        let dirs: Vec<String> = task
            .parameters
            .get("dirs")
            .and_then(|v| v.as_array())
            .map(|a| {
                a.iter()
                    .filter_map(|v| v.as_str().map(String::from))
                    .collect()
            })
            .unwrap_or_else(|| DEFAULT_SCAN_DIRS.iter().map(|s| s.to_string()).collect());

        let stats = load_stats(&workspace);
        let files = collect_source_files(&workspace, &dirs, max_files);
        let mut proposals: Vec<Value> = Vec::new();

        // Acumuladores por patrón
        let mut dep_files: Vec<String> = Vec::new(); // deprecated_module_referenced
        let mut large_files: Vec<String> = Vec::new();
        let mut deep_files: Vec<String> = Vec::new();
        let mut unwrap_files: Vec<String> = Vec::new();
        let mut unsafe_files: Vec<String> = Vec::new();
        let mut todo_files: Vec<String> = Vec::new();
        let mut notest_files: Vec<String> = Vec::new();
        let mut env_gaps: Vec<String> = Vec::new();

        // 1) Módulos deprecados referenciados (necesita dos pasadas:
        //    primero juntar nombres de módulos DEPRECATED, después contar
        //    referencias en el resto del código).
        let mut deprecated_mods: Vec<String> = Vec::new();
        let mut file_contents: HashMap<PathBuf, String> = HashMap::new();
        for f in &files {
            let Ok(content) = fs::read_to_string(f) else {
                continue;
            };
            if content.len() as u64 > MAX_FILE_BYTES {
                continue;
            }
            let header: String = content.lines().take(40).collect::<Vec<_>>().join("\n");
            if header.contains("DEPRECATED") || header.contains("deprecated") {
                if let Some(stem) = f.file_stem().and_then(|s| s.to_str()) {
                    // Stems cortos ("mod", "agent", "main") matchean por
                    // word-boundary en medio repo → ruido puro en refs.
                    if stem.len() >= 6 {
                        deprecated_mods.push(stem.to_string());
                    }
                }
            }
            file_contents.insert(f.clone(), content);
        }

        // 2) Conteo de referencias a cada módulo deprecado (barato:
        //    substring del stem en otros archivos). Regex compilado una
        //    vez por módulo deprecado, no por par archivo×módulo.
        let dep_res: Vec<(String, Regex)> = deprecated_mods
            .iter()
            .map(|dm| {
                (
                    dm.clone(),
                    Regex::new(&format!(r"\b{}\b", regex::escape(dm))).unwrap(),
                )
            })
            .collect();
        let mut dep_ref_counts: HashMap<String, usize> = HashMap::new();
        for (path, content) in &file_contents {
            for (dm, re) in &dep_res {
                // No contar la declaración del propio módulo.
                if path.file_stem().and_then(|s| s.to_str()) == Some(dm.as_str()) {
                    continue;
                }
                if re.is_match(content) {
                    *dep_ref_counts.entry(dm.clone()).or_insert(0) += 1;
                }
            }
        }
        for (dm, count) in &dep_ref_counts {
            if *count > 0 {
                dep_files.push(format!("{} ({} refs)", dm, count));
            }
        }

        // 3) Señales por archivo.
        for (path, content) in &file_contents {
            let rel = path
                .strip_prefix(&workspace)
                .unwrap_or(path)
                .to_string_lossy()
                .replace('\\', "/");
            let sig = analyze_file(path, &rel, content);
            if sig.lines > LARGE_FILE_LINES {
                large_files.push(format!("{} ({} líneas)", rel, sig.lines));
            }
            if sig.deep_nesting > 20 {
                deep_files.push(format!("{} ({} líneas nesting)", rel, sig.deep_nesting));
            }
            if sig.unwraps > 3 && !is_test_path(&rel) {
                unwrap_files.push(format!("{} ({} unwrap/expect)", rel, sig.unwraps));
            }
            if sig.unsafe_count > 0 {
                unsafe_files.push(format!("{} ({} unsafe)", rel, sig.unsafe_count));
            }
            if sig.todo_markers >= 5 {
                todo_files.push(format!("{} ({} marcadores)", rel, sig.todo_markers));
            }
            let in_src = rel.contains("/src/") || rel.starts_with("src/");
            if sig.pub_fns >= 5 && !sig.has_tests && in_src && rel.ends_with(".rs") {
                notest_files.push(rel.clone());
            }
        }

        // 4) Env vars usadas vs declaradas.
        let (used_env, defined_env) = scan_env_vars(&workspace, &dirs, max_files);
        for var in used_env.difference(&defined_env) {
            env_gaps.push(var.clone());
        }
        env_gaps.sort();

        // 5) Propuestas desde señales locales.
        if !dep_files.is_empty() {
            proposals.push(make_proposal(
                pattern_by_id("deprecated_module_referenced").unwrap(),
                dep_files.len(),
                dep_files.clone(),
                json!({"modules": dep_ref_counts}),
                &stats,
            ));
        }
        if !large_files.is_empty() {
            proposals.push(make_proposal(
                pattern_by_id("large_file_split").unwrap(),
                large_files.len(),
                large_files.clone(),
                json!({"threshold_lines": LARGE_FILE_LINES}),
                &stats,
            ));
        }
        if !deep_files.is_empty() {
            proposals.push(make_proposal(
                pattern_by_id("deep_nesting_refactor").unwrap(),
                deep_files.len(),
                deep_files.clone(),
                json!({"min_deep_lines": 20}),
                &stats,
            ));
        }
        if !unwrap_files.is_empty() || !unsafe_files.is_empty() {
            let mut ev = unwrap_files.clone();
            ev.extend(unsafe_files.iter().cloned());
            proposals.push(make_proposal(
                pattern_by_id("unwrap_in_production").unwrap(),
                ev.len(),
                ev,
                json!({"note": "unsafe también reportado en evidence"}),
                &stats,
            ));
        }
        if !todo_files.is_empty() {
            proposals.push(make_proposal(
                pattern_by_id("todo_fixme_density").unwrap(),
                todo_files.len(),
                todo_files.clone(),
                json!({"min_markers": 5}),
                &stats,
            ));
        }
        if !notest_files.is_empty() {
            proposals.push(make_proposal(
                pattern_by_id("missing_tests").unwrap(),
                notest_files.len(),
                notest_files.clone(),
                json!({"min_pub_fns": 5}),
                &stats,
            ));
        }
        if !env_gaps.is_empty() {
            proposals.push(make_proposal(
                pattern_by_id("env_var_undeclared").unwrap(),
                env_gaps.len(),
                env_gaps.clone(),
                json!({"vars": env_gaps.iter().take(50).cloned().collect::<Vec<_>>()}),
                &stats,
            ));
        }

        // 6) Señales de reportes previos (consume, no duplica sensores).
        if include_reports {
            if let Some(review) = read_fixed_report(&workspace, "semantic-review-latest.json")
                .or_else(|| read_latest_report(&workspace, "semantic-review-"))
            {
                let mut actionable = Vec::new();
                if let Some(verdicts) = review.get("verdicts").and_then(|v| v.as_array()) {
                    for v in verdicts {
                        let verdict = v.get("verdict").and_then(|x| x.as_str()).unwrap_or("");
                        if verdict.starts_with("wire_") || verdict.starts_with("prune_") {
                            if let Some(f) = v.get("file").and_then(|x| x.as_str()) {
                                actionable.push(format!("{} → {}", f, verdict));
                            }
                        }
                    }
                }
                if !actionable.is_empty() {
                    proposals.push(make_proposal(
                        pattern_by_id("dead_code_action").unwrap(),
                        actionable.len(),
                        actionable.clone(),
                        json!({"source": "semantic-review-latest.json"}),
                        &stats,
                    ));
                }
            }
            if let Some(orphan) = read_latest_report(&workspace, "orphan-analysis-") {
                let mut orphan_files = Vec::new();
                if let Some(tfb) = orphan
                    .get("top_files_by_bucket")
                    .and_then(|v| v.as_object())
                {
                    for bucket in ["unreachable", "dead_island", "dead_undeclared_module"] {
                        if let Some(arr) = tfb.get(bucket).and_then(|v| v.as_array()) {
                            for f in arr.iter().take(20) {
                                if let Some(file) = f.get("file").and_then(|v| v.as_str()) {
                                    orphan_files.push(format!("{} ({})", file, bucket));
                                }
                            }
                        }
                    }
                }
                if !orphan_files.is_empty() {
                    proposals.push(make_proposal(
                        pattern_by_id("orphan_module").unwrap(),
                        orphan_files.len(),
                        orphan_files,
                        json!({"source": "orphan-analysis-latest.json"}),
                        &stats,
                    ));
                }
            }
            if let Some(fresh) = read_fixed_report(&workspace, "doc-freshness-latest.json")
                .or_else(|| read_latest_report(&workspace, "doc-freshness-"))
            {
                let stale = fresh
                    .get("docs_stale")
                    .or_else(|| fresh.get("stale_docs"))
                    .and_then(|v| v.as_array())
                    .map(|a| a.len())
                    .unwrap_or(0);
                let dormant = fresh
                    .get("dormant_learnings")
                    .and_then(|v| v.as_array())
                    .map(|a| a.len())
                    .unwrap_or(0);
                if stale + dormant > 0 {
                    proposals.push(make_proposal(
                        pattern_by_id("stale_docs").unwrap(),
                        stale + dormant,
                        vec![format!("{} docs stale + {} learnings dormidos", stale, dormant)],
                        json!({"source": "doc-freshness-latest.json", "docs_stale": stale, "dormant_learnings": dormant}),
                        &stats,
                    ));
                }
            }
        }

        // 7) Rankear, filtrar, cap.
        proposals.sort_by(|a, b| {
            b.get("score")
                .and_then(|v| v.as_u64())
                .cmp(&a.get("score").and_then(|v| v.as_u64()))
        });
        proposals
            .retain(|p| p.get("score").and_then(|v| v.as_u64()).unwrap_or(0) >= min_score as u64);
        proposals.truncate(max_proposals);

        // 8) Reporte + resultado.
        let ts = chrono::Utc::now().to_rfc3339();
        let out = json!({
            "schema": "improvement-discovery/v1",
            "generated_at": ts,
            "agent": "ImprovementDiscoveryAgent",
            "method": "deterministic: file signals + pattern catalog + historical outcome stats — sin LLM",
            "files_scanned": file_contents.len(),
            "deprecated_modules_found": deprecated_mods.len(),
            "env_vars_used": used_env.len(),
            "env_vars_declared": defined_env.len(),
            "proposals_total": proposals.len(),
            "proposals": proposals,
            "stats_path": stats_path(&workspace).display().to_string(),
            "predictor_hint": "Cada proposal.top lleva predicted_effect + verify_with: ejecutar el verify_with y luego record_outcome para cerrar el loop predict→execute→learn.",
        });

        let stamp = ts.replace([':', '.'], "-");
        let allowed_files = task_allowed_files(task);
        let report_paths = match scan_report_paths(&workspace, &stamp, allowed_files.as_deref()) {
            Ok(paths) => paths,
            Err(error) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    error,
                    start.elapsed().as_millis() as u64,
                );
            }
        };
        let reports_dir = workspace.join(REPORTS_DIR);
        if let Err(error) = fs::create_dir_all(&reports_dir) {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("No se pudo crear reports/: {error}"),
                start.elapsed().as_millis() as u64,
            );
        }
        let serialized = match serde_json::to_string_pretty(&out) {
            Ok(serialized) => serialized,
            Err(error) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("No se pudo serializar el reporte: {error}"),
                    start.elapsed().as_millis() as u64,
                );
            }
        };
        for report_path in report_paths {
            if let Err(error) = fs::write(&report_path, &serialized) {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("No se pudo escribir {}: {error}", report_path.display()),
                    start.elapsed().as_millis() as u64,
                );
            }
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "files_scanned": file_contents.len(),
                "proposals_total": out["proposals_total"],
                "top_proposals": out["proposals"].as_array().map(|a| {
                    a.iter().take(10).cloned().collect::<Vec<_>>()
                }).unwrap_or_default(),
                "report": "reports/improvements-latest.json",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "ImprovementDiscoveryAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "improvement_discovery".to_string(),
            "code_smells".to_string(),
            "proposal_generation".to_string(),
            "pattern_scoring".to_string(),
            "outcome_learning".to_string(),
            "deterministic_audit".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ImprovementDiscoveryAgent)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_has_unique_patterns() {
        let mut seen = HashSet::new();
        for p in PATTERNS {
            assert!(seen.insert(p.id), "patrón duplicado: {}", p.id);
        }
        assert!(PATTERNS.iter().any(|p| p.id == "delegate_verify_loop"));
    }

    #[test]
    fn success_multiplier_is_bounded() {
        let mut stats = HashMap::new();
        assert_eq!(success_multiplier(&stats, "x"), 0.5);
        stats.insert("x".to_string(), (10, 0, 0));
        let m = success_multiplier(&stats, "x");
        assert!(m > 0.5 && m <= 1.0, "multiplier fuera de rango: {m}");
        stats.insert("y".to_string(), (0, 10, 10));
        let m2 = success_multiplier(&stats, "y");
        assert!(m2 < 0.5, "patrón fallido no debería premiarse: {m2}");
    }

    #[test]
    fn scan_respects_explicit_report_scope_and_preserves_legacy_outputs() {
        let workspace = std::env::temp_dir().join("improvement-scan-scope");
        let allowed = vec!["reports/improvements-latest.json".to_string()];
        let scoped = scan_report_paths(&workspace, "stamp", Some(&allowed)).unwrap();
        assert_eq!(
            scoped,
            vec![workspace.join("reports").join("improvements-latest.json")]
        );
        assert!(scan_report_paths(&workspace, "stamp", Some(&[])).is_err());

        let legacy = scan_report_paths(&workspace, "stamp", None).unwrap();
        assert_eq!(legacy.len(), 2);
        assert!(legacy[1].ends_with("improvements-stamp.json"));
    }

    #[test]
    fn record_outcome_validates_pattern_and_write_scope() {
        let tmp = std::env::temp_dir().join(format!("imp-test-{}", std::process::id()));
        let _ = fs::create_dir_all(&tmp);
        let stats_file = tmp.join("stats.json");
        std::env::set_var("IMPROVEMENT_STATS_PATH", &stats_file);
        assert!(record_outcome(&tmp, "no_existe", "implemented", None).is_err());

        let wrong_scope = vec!["reports/other.json".to_string()];
        assert!(record_outcome(
            &tmp,
            "unwrap_in_production",
            "implemented",
            Some(&wrong_scope)
        )
        .is_err());
        assert!(!stats_file.exists());

        let allowed = vec!["stats.json".to_string()];
        assert!(record_outcome(
            &tmp,
            "unwrap_in_production",
            "implemented",
            Some(&allowed)
        )
        .is_ok());
        assert!(stats_file.exists());
        std::env::remove_var("IMPROVEMENT_STATS_PATH");
        let _ = fs::remove_dir_all(&tmp);
    }

    #[tokio::test]
    async fn scan_produces_ranked_proposals_on_fixture() {
        let tmp = std::env::temp_dir().join(format!("imp-e2e-{}", std::process::id()));
        let src = tmp.join("src");
        fs::create_dir_all(&src).unwrap();
        // Fixture: unwraps + TODOs densos + env var no declarada +
        // pub fns sin tests → debe disparar >=3 patrones.
        let mut body = String::new();
        for i in 0..6 {
            body.push_str(&format!("pub fn f{i}() -> i32 {{ let x = std::env::var(\"MISSING_VAR_XYZ_{i}\").unwrap(); x.parse().unwrap() }}\n"));
        }
        for _ in 0..6 {
            body.push_str("// TODO: arreglar\n");
        }
        fs::write(src.join("foo.rs"), body).unwrap();
        fs::write(tmp.join(".env.example"), "OTHER_VAR=1\n").unwrap();

        std::env::set_var("BYEBUT_WORKSPACE_ROOT", &tmp);
        std::env::set_var("IMPROVEMENT_STATS_PATH", tmp.join("stats.json"));

        let task = Task {
            task_id: "t-e2e".to_string(),
            task_type: "improvement".to_string(),
            parameters: HashMap::from([
                ("mode".to_string(), json!("scan")),
                ("dirs".to_string(), json!(["src"])),
                ("include_reports".to_string(), json!(false)),
                ("max_files".to_string(), json!(100)),
            ]),
            context: None,
            required_capability: None,
            agent_name: None,
        };

        let res = ImprovementDiscoveryAgent.execute(&task).await;
        std::env::remove_var("BYEBUT_WORKSPACE_ROOT");
        std::env::remove_var("IMPROVEMENT_STATS_PATH");
        let _ = fs::remove_dir_all(&tmp);

        assert!(res.success, "scan falló: {:?}", res.error);
        let total = res.result["proposals_total"].as_u64().unwrap_or(0);
        assert!(
            total >= 3,
            "esperaba >=3 propuestas, got {total}: {}",
            res.result
        );
        let top = res.result["top_proposals"].as_array().unwrap();
        assert!(!top.is_empty());
        assert!(top[0].get("pattern_id").is_some());
        assert!(top[0].get("predicted_effect").is_some());
        assert!(tmp.join("reports").exists() || !res.result["report"].is_null());
    }

    #[tokio::test]
    async fn cognitive_discovery_detects_cross_domain_patterns() {
        let tmp = std::env::temp_dir().join(format!("cog-disc-{}", std::process::id()));
        let server_routes = tmp.join("server/routes");
        let rust_src = tmp.join("rust-sidecar/src");
        let landing_components = tmp.join("landing-next/src/components");
        
        fs::create_dir_all(&server_routes).unwrap();
        fs::create_dir_all(&rust_src).unwrap();
        fs::create_dir_all(&landing_components).unwrap();
        
        // Fixture: endpoint + sidecar + component con nombres similares
        fs::write(
            server_routes.join("auth.ts"),
            r#"export const router = {
  get: (path: string, handler: Function) => {},
  post: (path: string, handler: Function) => {},
};
export default router;
"#,
        ).unwrap();
        
        fs::write(
            rust_src.join("auth.rs"),
            r#"use axum::Router;
pub fn auth_router() -> Router {
    Router::new()
}
"#,
        ).unwrap();
        
        fs::write(
            landing_components.join("AuthButton.tsx"),
            r#"export default function AuthButton() {
  return <button>Login</button>;
}
"#,
        ).unwrap();

        std::env::set_var("BYEBUT_WORKSPACE_ROOT", &tmp);
        std::env::set_var("IMPROVEMENT_STATS_PATH", tmp.join("stats.json"));

        let task = Task {
            task_id: "t-cog".to_string(),
            task_type: "improvement".to_string(),
            parameters: HashMap::from([
                ("mode".to_string(), json!("cognitive_discovery")),
                ("dirs".to_string(), json!(["server/routes", "rust-sidecar/src", "landing-next/src/components"])),
                ("max_files".to_string(), json!(100)),
                ("max_proposals".to_string(), json!(10)),
            ]),
            context: None,
            required_capability: None,
            agent_name: None,
        };

        let res = ImprovementDiscoveryAgent.execute(&task).await;
        std::env::remove_var("BYEBUT_WORKSPACE_ROOT");
        std::env::remove_var("IMPROVEMENT_STATS_PATH");
        let _ = fs::remove_dir_all(&tmp);

        assert!(res.success, "cognitive_discovery falló: {:?}", res.error);
        // Verificar que el modo se ejecutó y generó output estructurado
        assert!(res.result.get("features_scanned").is_some());
        assert!(res.result.get("gaps_detected").is_some());
        assert!(res.result.get("patterns_found").is_some());
        assert!(res.result.get("opportunities_total").is_some());
        assert!(res.result.get("top_opportunities").is_some());
        // El reporte debe existir
        assert!(res.result["report"].is_string());
    }
}
