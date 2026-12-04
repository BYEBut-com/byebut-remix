//! SemanticReviewAgent — review semántica de código "muerto" (2026-11-18).
//!
//! El wiring audit y el orphan-analysis clasifican por REFERENCIAS
//! (nombre aparece o no en otros archivos). Eso encuentra candidatos,
//! pero no entiende la INTENCIÓN del código: un módulo puede estar
//! huérfano porque es basura, porque está deprecado, porque es una
//! feature apagada que vale la pena encender, o porque es un duplicado.
//!
//! Este agente hace la segunda pasada — la que antes hacía un humano
//! leyendo los fuentes: para cada archivo en los buckets muertos
//! (unreachable / dead_island / dead_undeclared_module) del último
//! `reports/orphan-analysis-latest.json`, lee el header del archivo y
//! aplica reglas semánticas → verdict por archivo:
//!
//!   prune_deprecated   header dice DEPRECATED / "use X instead"
//!   prune_fragment     draft truncado de parche (knowledge/*_part*, etc.)
//!   prune_blocked      feature bloqueada por gate legal/negocio (token, L1)
//!   wire_learning      learning/feedback/capture → conectar al flywheel
//!   wire_impact        CO2/ESG/certificates/impact → wedge certificados
//!   wire_security      security/sentinel/audit/vuln → superficie B2B
//!   wire_studio        generators (docker/cicd/git_hook/logging) → Studio
//!   wire_devtools      debugger/inspector/analysis → wedge DIANA/SPARK
//!   verify_wasm        dice "compiled to WebAssembly" → verificar build wasm
//!   keep_test          test/proptest/bench utils → mantener
//!   needs_review       sin señales claras → cola humana
//!
//! Salidas:
//!   reports/semantic-review-latest.json
//!   reports/semantic-review-<ts>.json
//!
//! Determinista, sin LLM. parameters.report permite apuntar a otro
//! orphan-analysis JSON; parameters.max_files capa el escaneo.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

const REPORTS_DIR: &str = "reports";
const MAX_HEADER_LINES: usize = 40;
const DEFAULT_MAX_FILES: usize = 400;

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

fn latest_orphan_analysis(workspace: &Path, param: Option<&str>) -> Option<PathBuf> {
    if let Some(p) = param {
        let cand = workspace.join(p);
        if cand.exists() {
            return Some(cand);
        }
    }
    let dir = workspace.join(REPORTS_DIR);
    let mut files: Vec<PathBuf> = fs::read_dir(&dir)
        .ok()?
        .filter_map(|e| e.ok().map(|x| x.path()))
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.starts_with("orphan-analysis-") && n.ends_with(".json"))
                .unwrap_or(false)
        })
        .collect();
    files.sort();
    files.pop()
}

fn read_header(path: &Path) -> String {
    let Ok(src) = fs::read_to_string(path) else {
        return String::new();
    };
    src.lines()
        .take(MAX_HEADER_LINES)
        .collect::<Vec<_>>()
        .join("\n")
        .to_lowercase()
}

/// Reglas semánticas sobre (path relativo, header en lowercase).
/// Devuelve (verdict, razón, acción sugerida).
fn classify(rel_path: &str, header: &str) -> (&'static str, String, &'static str) {
    let p = rel_path.to_lowercase();
    let h = header;

    // 1. deprecación explícita — OJO: "allow(deprecated)" es un lint-allow,
    // no un módulo deprecado (falso positivo verificado 2026-12-04:
    // chat_interface.rs está vivo y consume desde main.rs/api/*).
    let h_clean = h.replace("allow(deprecated)", "").replace("allow( deprecated )", "");
    if h_clean.contains("deprecated:") || h_clean.contains("#[deprecated") || h_clean.contains("use wellnessengine instead") {
        return (
            "prune_deprecated",
            "header declara DEPRECATED/superado".into(),
            "borrar archivo — reemplazado por otro módulo",
        );
    }
    // 2. fragmentos de parche (drafts truncados)
    if p.contains("knowledge/part")
        || p.contains("knowledge/final_part")
        || p.contains("runtime_new")
        || p.contains("temp_runtime")
        || h.contains("truncated")
    {
        return (
            "prune_fragment",
            "draft de parche no declarado (mod.rs lo documenta)".into(),
            "borrar — residuo de generación, ni compila",
        );
    }
    // 3. bloqueado por gate legal/negocio
    if p.contains("blockchain") || p.contains("/l1") || h.contains("launch gate") {
        return (
            "prune_blocked",
            "feature bloqueada (token/L1 launch gate)".into(),
            "mover a _attic/ hasta que se levante el gate",
        );
    }
    // 4. wasm — puede compilarse aparte
    if h.contains("wasm") || h.contains("webassembly") || p.contains("heatmap") {
        return (
            "verify_wasm",
            "declara compilación wasm-pack — puede no ser dead real".into(),
            "verificar si tiene target wasm propio antes de podar",
        );
    }
    // 5. tests/benches
    if p.contains("/tests/") || p.contains("_test") || p.contains("proptest") || p.contains("bench") {
        return (
            "keep_test",
            "utilidad de testing".into(),
            "mantener — cobertura",
        );
    }
    // 6. generators → Studio / codegen
    if p.contains("generator") || p.contains("git_hook") || p.contains("cicd") || p.contains("docker") || p.contains("logging_gen") {
        return (
            "wire_studio",
            "generador de scaffolding para apps".into(),
            "conectar a ByeBut Studio / generatorEngine",
        );
    }
    // 7. learning / feedback / capture
    if p.contains("learn") || p.contains("capture") || p.contains("feedback") || p.contains("continuous_") || p.contains("meta_learn") || h.contains("learning") {
        return (
            "wire_learning",
            "motor de aprendizaje/feedback".into(),
            "conectar al flywheel de learning (Neural Learning Bridge)",
        );
    }
    // 8. impact / ESG / certificates
    if p.contains("co2") || p.contains("esg") || p.contains("carbon") || p.contains("impact") || p.contains("certificate") || h.contains("carbon credit") {
        return (
            "wire_impact",
            "capacidad de impacto/ESG/certificados".into(),
            "conectar al wedge certificados de impacto (ZKP)",
        );
    }
    // 9. security
    if p.contains("security") || p.contains("sentinel") || p.contains("vulnerab") || p.contains("audit") || p.contains("secret") || h.contains("security") {
        return (
            "wire_security",
            "suite de seguridad".into(),
            "conectar a superficie B2B security",
        );
    }
    // 10. devtools / debugger / analysis
    if p.contains("debug") || p.contains("inspector") || p.contains("analysis") || p.contains("audit") {
        return (
            "wire_devtools",
            "capacidad de análisis/dev-tools".into(),
            "conectar al wedge DIANA/SPARK o a ObservabilityAgent",
        );
    }
    // 11. tracing/observability integration
    if p.contains("trace") || p.contains("swarm_integration") || p.contains("telemetry") {
        return (
            "wire_observability",
            "integración de tracing/telemetry".into(),
            "conectar al event bus / TraceSink",
        );
    }
    (
        "needs_review",
        "sin señales semánticas claras".into(),
        "revisión humana o agente LLM",
    )
}

pub struct SemanticReviewAgent;

#[async_trait]
impl Subagent for SemanticReviewAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let workspace = workspace_root();

        let report_param = task
            .parameters
            .get("report")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let max_files = task
            .parameters
            .get("max_files")
            .and_then(|v| v.as_u64())
            .map(|v| v as usize)
            .unwrap_or_else(|| env_usize("SEMANTIC_REVIEW_MAX_FILES", DEFAULT_MAX_FILES));

        let Some(analysis_path) = latest_orphan_analysis(&workspace, report_param.as_deref()) else {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "no orphan-analysis-*.json encontrado — correr analyze-orphans.mjs primero".into(),
                start.elapsed().as_millis() as u64,
            );
        };

        let analysis: Value = match fs::read_to_string(&analysis_path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
        {
            Some(v) => v,
            None => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("orphan-analysis ilegible: {}", analysis_path.display()),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        // archivos en buckets muertos: top_files_by_bucket + unreachable_sample
        let dead_buckets = ["unreachable", "dead_island", "dead_undeclared_module"];
        let mut files: Vec<(String, String)> = Vec::new(); // (bucket, file)
        if let Some(tfb) = analysis.get("top_files_by_bucket").and_then(|v| v.as_object()) {
            for b in dead_buckets {
                if let Some(arr) = tfb.get(b).and_then(|v| v.as_array()) {
                    for f in arr {
                        if let Some(file) = f.get("file").and_then(|v| v.as_str()) {
                            files.push((b.to_string(), file.to_string()));
                        }
                    }
                }
            }
        }
        // dedup por archivo
        files.sort();
        files.dedup();
        files.truncate(max_files);

        let mut verdicts: Vec<Value> = Vec::new();
        let mut counts: BTreeMap<String, usize> = BTreeMap::new();
        for (bucket, file) in &files {
            let abs = workspace.join(file);
            let header = read_header(&abs);
            let (verdict, reason, action) = classify(file, &header);
            *counts.entry(verdict.to_string()).or_insert(0) += 1;
            verdicts.push(json!({
                "file": file,
                "bucket": bucket,
                "verdict": verdict,
                "reason": reason,
                "suggested_action": action,
                "header_preview": header.lines().take(6).collect::<Vec<_>>().join(" | "),
            }));
        }

        // resumen por verdict con acciones
        let mut by_verdict: BTreeMap<String, Vec<String>> = BTreeMap::new();
        for v in &verdicts {
            let verdict = v["verdict"].as_str().unwrap_or("?").to_string();
            let file = v["file"].as_str().unwrap_or("?").to_string();
            by_verdict.entry(verdict).or_default().push(file);
        }

        let ts = chrono::Utc::now().to_rfc3339();
        let out = json!({
            "schema": "semantic-review/v1",
            "generated_at": ts,
            "agent": "SemanticReviewAgent",
            "source_analysis": analysis_path.file_name().and_then(|n| n.to_str()).unwrap_or("?"),
            "files_reviewed": verdicts.len(),
            "verdict_counts": counts,
            "by_verdict": by_verdict.iter().map(|(k, v)| json!({"verdict": k, "files": v})).collect::<Vec<_>>(),
            "verdicts": verdicts,
            "method": "header heuristics sobre orphan-analysis dead buckets — determinista, sin LLM",
        });

        let reports_dir = workspace.join(REPORTS_DIR);
        let _ = fs::create_dir_all(&reports_dir);
        let stamp = ts.replace([':', '.'], "-");
        let latest = reports_dir.join("semantic-review-latest.json");
        let dated = reports_dir.join(format!("semantic-review-{}.json", stamp));
        let _ = fs::write(&latest, serde_json::to_string_pretty(&out).unwrap_or_default());
        let _ = fs::write(&dated, serde_json::to_string_pretty(&out).unwrap_or_default());

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "files_reviewed": verdicts_len(&out),
                "verdict_counts": out["verdict_counts"],
                "report": "reports/semantic-review-latest.json",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "SemanticReviewAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "semantic_review".to_string(),
            "dead_code_triage".to_string(),
            "intent_classification".to_string(),
            "wire_vs_prune".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(SemanticReviewAgent)
    }
}

fn verdicts_len(out: &Value) -> usize {
    out["files_reviewed"].as_u64().unwrap_or(0) as usize
}
