//! Self-training loop — ingestión de ejemplos SFT validados al dataset canónico.
//!
//! Cierra el ciclo: agentes generan outputs → se validan → se persisten en
//! `.agents/training/canonical/self_generated/self_training.jsonl` → el
//! `spawn_dataset_refresher` de main.rs recarga el CanonicalDataset en
//! memoria → los agentes RAG recuperan el nuevo conocimiento en inferencia.
//!
//! Reglas (heredadas de MANIFEST.md):
//! - NUNCA aceptar outputs con `"simulated": true` o "[SIMULATED]".
//! - Solo formato SFT: {task_id, domain, input.query, expected_output}.
//! - Escritura append-only atómica por línea (JSONL).

use serde::Deserialize;
use std::fs::OpenOptions;
use std::io::Write;
use std::path::PathBuf;

use super::predictions::reload_canonical_dataset;

const SELF_DIR: &str = ".agents/training/canonical/self_generated";
const SELF_FILE: &str = "self_training.jsonl";
const MAX_EXAMPLES_RETURNED: usize = 50;

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
}

fn self_file() -> PathBuf {
    repo_root().join(SELF_DIR).join(SELF_FILE)
}

/// Request de alta de ejemplo (payload del endpoint POST .../dataset/examples).
#[derive(Debug, Deserialize)]
pub struct NewExampleRequest {
    /// Query/pregunta en lenguaje natural.
    pub query: String,
    /// Output esperado: string plano u objeto JSON (se serializa).
    #[serde(alias = "expected_output")]
    pub output: serde_json::Value,
    /// Dominio del ejemplo (default "self_training").
    #[serde(default)]
    pub domain: Option<String>,
    /// ID de agente que generó el ejemplo (trazabilidad).
    #[serde(default)]
    pub source_agent: Option<String>,
    /// Repo/workspace del ejemplo (namespacing multi-repo). Default:
    /// `repo_tag()` del deployment (BYEBUT_REPO → "byebut-remix").
    #[serde(default)]
    pub repo: Option<String>,
}

/// Valida que el output no sea un placeholder simulado.
fn validate_output(output: &serde_json::Value) -> Result<(), String> {
    let serialized = serde_json::to_string(output).unwrap_or_default();
    if serialized.contains("\"simulated\":true") || serialized.contains("\"simulated\": true") {
        return Err(
            "Output rechazado: contiene \"simulated\": true (Mock Transparency policy)".into(),
        );
    }
    if serialized.contains("[SIMULATED]") {
        return Err("Output rechazado: contiene marcador [SIMULATED]".into());
    }
    Ok(())
}

/// Agrega un ejemplo SFT validado al dataset canónico self-generated y
/// recarga el CanonicalDataset en memoria. Devuelve (task_id, total_examples).
pub fn append_example(req: &NewExampleRequest) -> Result<(String, usize), String> {
    let query = req.query.trim();
    if query.len() < 10 {
        return Err("query demasiado corta (mínimo 10 caracteres)".into());
    }
    if req.output.is_null() {
        return Err("output vacío".into());
    }
    validate_output(&req.output)?;

    let path = self_file();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("No se pudo crear {}: {}", parent.display(), e))?;
    }

    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let task_id = format!("st_{nanos}");

    let domain = req
        .domain
        .clone()
        .filter(|d| !d.trim().is_empty())
        .unwrap_or_else(|| "self_training".to_string());

    // Registro en formato SFT canónico (ver MANIFEST.md schema preferido).
    // `repo` namespaced: records de otro repo no entran al RAG de este
    // deployment (CanonicalDataset::load filtra por repo_tag()).
    let repo = crate::repo_scope::resolve_optional(req.repo.as_deref());
    let mut record = serde_json::json!({
        "task_id": task_id,
        "domain": domain,
        "repo": repo,
        "input": { "query": query },
        "expected_output": req.output,
    });
    if let Some(agent) = &req.source_agent {
        record["source_agent"] = serde_json::json!(agent);
    }

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| format!("No se pudo abrir {}: {}", path.display(), e))?;
    writeln!(file, "{}", serde_json::to_string(&record).map_err(|e| e.to_string())?)
        .map_err(|e| format!("No se pudo escribir ejemplo: {}", e))?;

    // Recarga inmediata — no esperar al tick del refresher.
    let total = reload_canonical_dataset()?;
    Ok((task_id, total))
}

/// Últimos ejemplos self-generated (más reciente primero).
pub fn recent_examples(limit: usize) -> Result<Vec<serde_json::Value>, String> {
    let path = self_file();
    if !path.exists() {
        return Ok(Vec::new());
    }
    let content = std::fs::read_to_string(&path)
        .map_err(|e| format!("Error leyendo {}: {}", path.display(), e))?;
    let limit = limit.clamp(1, MAX_EXAMPLES_RETURNED);
    let mut records: Vec<serde_json::Value> = content
        .lines()
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect();
    let skip = records.len().saturating_sub(limit);
    records.drain(..skip);
    records.reverse();
    Ok(records)
}

/// Queries ya persistidas en self_training.jsonl (para dedup de auto-ingesta).
pub fn existing_queries() -> std::collections::HashSet<String> {
    let path = self_file();
    let Ok(content) = std::fs::read_to_string(path) else {
        return std::collections::HashSet::new();
    };
    content
        .lines()
        .filter_map(|l| serde_json::from_str::<serde_json::Value>(l).ok())
        .filter_map(|v| {
            v.get("input")
                .and_then(|i| i.get("query"))
                .and_then(|q| q.as_str())
                .map(String::from)
        })
        .collect()
}

/// Total de ejemplos self-generated persistidos.
pub fn self_generated_count() -> usize {
    let path = self_file();
    std::fs::read_to_string(path)
        .map(|c| c.lines().filter(|l| !l.trim().is_empty()).count())
        .unwrap_or(0)
}
