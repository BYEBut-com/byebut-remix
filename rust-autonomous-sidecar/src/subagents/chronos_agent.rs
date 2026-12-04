//! ChronosAgent - Subagente de orquestación de builds impulsado por CHRONOS
//!
//! Envuelve `ChronosIntegration::orchestrate_build` (rust-shared-modules::chronos):
//! - Resolución semántica de dependencias (DependencyResolver)
//! - Detección predictiva de conflictos (ConflictDetector)
//! - Optimización de DAG de build paralelo (BuildOptimizer)
//! - Manifest de caché BICC (ChronosBiccExtension)
//!
//! Inputs (task.parameters, JSON):
//! - `manifest_deps`: array de triples [name, version_req, source] u objetos {name, version, source}
//! - `conflict_pairs`: array de triples [name, version_a, version_b]
//! - `crates`: array de strings (nodos del DAG)
//! - `dag_deps`: objeto {crate: [deps]}
//! - `auto_workspace`: bool — si true, deriva inputs del workspace Cargo.toml
//!   raíz (workspace.dependencies → manifest_deps, members → crates,
//!   path-deps entre members → dag_deps). conflict_pairs queda vacío
//!   (no inferible honestamente).

use super::{Subagent, SubagentResult, Task};
use crate::modules::chronos_integration::ChronosIntegration;
use async_trait::async_trait;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

pub struct ChronosAgent {
    chronos: Arc<ChronosIntegration>,
}

impl ChronosAgent {
    pub fn new() -> Self {
        Self {
            chronos: Arc::new(ChronosIntegration::new()),
        }
    }
}

impl Default for ChronosAgent {
    fn default() -> Self {
        Self::new()
    }
}

fn workspace_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
}

/// Parsea un array JSON de deps a triples (String, String, String).
fn parse_string_triples(value: Option<&serde_json::Value>) -> Vec<(String, String, String)> {
    let Some(arr) = value.and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    arr.iter()
        .filter_map(|item| {
            if let Some(t) = item.as_array() {
                if t.len() >= 3 {
                    return Some((
                        t[0].as_str()?.to_string(),
                        t[1].as_str()?.to_string(),
                        t[2].as_str()?.to_string(),
                    ));
                }
            }
            if item.is_object() {
                let name = item.get("name")?.as_str()?.to_string();
                let version = item
                    .get("version")
                    .or_else(|| item.get("version_req"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("*")
                    .to_string();
                let source = item
                    .get("source")
                    .and_then(|v| v.as_str())
                    .unwrap_or("cargo")
                    .to_string();
                return Some((name, version, source));
            }
            None
        })
        .collect()
}

fn parse_conflict_pairs(value: Option<&serde_json::Value>) -> Vec<(String, String, String)> {
    let Some(arr) = value.and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    arr.iter()
        .filter_map(|item| {
            let t = item.as_array()?;
            if t.len() >= 3 {
                Some((
                    t[0].as_str()?.to_string(),
                    t[1].as_str()?.to_string(),
                    t[2].as_str()?.to_string(),
                ))
            } else {
                None
            }
        })
        .collect()
}

fn parse_crates(value: Option<&serde_json::Value>) -> Vec<String> {
    value
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default()
}

fn parse_dag_deps(value: Option<&serde_json::Value>) -> HashMap<String, Vec<String>> {
    let mut dag = HashMap::new();
    if let Some(obj) = value.and_then(|v| v.as_object()) {
        for (k, v) in obj {
            let deps: Vec<String> = v
                .as_array()
                .map(|arr| {
                    arr.iter()
                        .filter_map(|d| d.as_str().map(String::from))
                        .collect()
                })
                .unwrap_or_default();
            dag.insert(k.clone(), deps);
        }
    }
    dag
}

/// Deriva inputs de CHRONOS desde el workspace Cargo.toml raíz.
fn workspace_inputs() -> Result<
    (
        Vec<(String, String, String)>,
        Vec<(String, String, String)>,
        Vec<String>,
        HashMap<String, Vec<String>>,
    ),
    String,
> {
    let root = workspace_root();
    let manifest_path = root.join("Cargo.toml");
    let content = std::fs::read_to_string(&manifest_path)
        .map_err(|e| format!("No se pudo leer {}: {}", manifest_path.display(), e))?;
    let doc: toml::Value = content
        .parse()
        .map_err(|e| format!("Cargo.toml raíz inválido: {}", e))?;

    // workspace.dependencies → manifest_deps (name, req, "cargo")
    let mut manifest_deps = Vec::new();
    if let Some(deps) = doc
        .get("workspace")
        .and_then(|w| w.get("dependencies"))
        .and_then(|d| d.as_table())
    {
        for (name, spec) in deps {
            let req = match spec {
                toml::Value::String(s) => s.clone(),
                toml::Value::Table(t) => t
                    .get("version")
                    .and_then(|v| v.as_str())
                    .unwrap_or("*")
                    .to_string(),
                _ => "*".to_string(),
            };
            manifest_deps.push((name.clone(), req, "cargo".to_string()));
        }
    }

    // workspace.members → crates
    let mut crates: Vec<String> = doc
        .get("workspace")
        .and_then(|w| w.get("members"))
        .and_then(|m| m.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    crates.sort();
    crates.dedup();
    let member_set: std::collections::HashSet<&str> =
        crates.iter().map(|c| c.as_str()).collect();

    // dag_deps: para cada member, parsear su Cargo.toml y registrar edges
    // hacia otros members (deps de tipo path dentro del workspace).
    let mut dag: HashMap<String, Vec<String>> = HashMap::new();
    for member in &crates {
        let member_toml = root.join(member).join("Cargo.toml");
        let Ok(content) = std::fs::read_to_string(&member_toml) else {
            continue;
        };
        let Ok(doc) = content.parse::<toml::Value>() else {
            continue;
        };
        let mut edges = Vec::new();
        for section in ["dependencies", "dev-dependencies", "build-dependencies"] {
            if let Some(table) = doc.get(section).and_then(|d| d.as_table()) {
                for (dep_name, spec) in table {
                    // path dep → edge si el nombre coincide con un member conocido
                    // (aproximación por nombre de paquete/dir)
                    if spec.get("path").is_some() {
                        // Resolver nombre del paquete target via su Cargo.toml si existe
                        for cand in &crates {
                            if cand == dep_name || cand.ends_with(&format!("/{}", dep_name)) {
                                edges.push(cand.clone());
                            }
                        }
                    } else if member_set.contains(dep_name.as_str()) {
                        edges.push(dep_name.clone());
                    }
                }
            }
        }
        edges.sort();
        edges.dedup();
        dag.insert(member.clone(), edges);
    }

    Ok((manifest_deps, Vec::new(), crates, dag))
}

#[async_trait]
impl Subagent for ChronosAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("plan_build");
        let strict = task
            .parameters
            .get("strict")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

        let manual_manifest = parse_string_triples(task.parameters.get("manifest_deps"));
        let manual_conflicts = parse_conflict_pairs(task.parameters.get("conflict_pairs"));
        let manual_crates = parse_crates(task.parameters.get("crates"));
        let manual_dag = parse_dag_deps(task.parameters.get("dag_deps"));
        let has_manual_inputs =
            !manual_manifest.is_empty() || !manual_crates.is_empty() || !manual_dag.is_empty();

        // Fallback inteligente: si no se pasaron inputs manuales ni strict=true,
        // activamos auto_workspace salvo que auto_workspace venga explícito false con strict.
        let explicit_auto = task
            .parameters
            .get("auto_workspace")
            .and_then(|v| v.as_bool());
        let auto_workspace = match explicit_auto {
            Some(v) => v,
            None => !has_manual_inputs && !strict,
        };

        let (manifest_deps, conflict_pairs, crates, dag_deps) = if auto_workspace {
            match workspace_inputs() {
                Ok(inputs) => inputs,
                Err(e) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        e,
                        start.elapsed().as_millis() as u64,
                    )
                }
            }
        } else {
            (manual_manifest, manual_conflicts, manual_crates, manual_dag)
        };

        let conflict_refs: Vec<(&str, &str, &str)> = conflict_pairs
            .iter()
            .map(|(a, b, c)| (a.as_str(), b.as_str(), c.as_str()))
            .collect();

        let report = self.chronos.orchestrate_build(
            &manifest_deps,
            &conflict_refs,
            &crates,
            &dag_deps,
        );

        let inputs_empty = manifest_deps.is_empty() && crates.is_empty();
        let result = serde_json::json!({
            "simulated": false,
            "engine": "chronos",
            "mode": mode,
            "auto_workspace": auto_workspace,
            "inputs": {
                "manifest_deps": manifest_deps.len(),
                "conflict_pairs": conflict_pairs.len(),
                "crates": crates.len(),
                "dag_nodes": dag_deps.len(),
            },
            "workspace_crates": if mode == "workspace_graph" { serde_json::json!(crates) } else { serde_json::Value::Null },
            "workspace_dag": if mode == "workspace_graph" { serde_json::json!(dag_deps) } else { serde_json::Value::Null },
            "report": report,
            "note": if inputs_empty {
                "Sin inputs: pasá manifest_deps/crates/dag_deps o auto_workspace=true"
            } else {
                ""
            },
        });

        if inputs_empty {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "CHRONOS sin inputs: proveé manifest_deps/crates/dag_deps o auto_workspace=true"
                    .to_string(),
                start.elapsed().as_millis() as u64,
            );
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "ChronosAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "dependency_resolution".to_string(),
            "conflict_prediction".to_string(),
            "build_dag_optimization".to_string(),
            "bicc_cache_manifest".to_string(),
            "workspace_analysis".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ChronosAgent::new())
    }
}
