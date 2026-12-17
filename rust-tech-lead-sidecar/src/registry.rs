//! Registry — mapea nombre de agente del swarm → archivo(s) fuente Rust.
//!
//! Convención: `CodeGenerationAgent` → `code_generation_agent.rs` en
//! `rust-autonomous-sidecar/src/subagents/` (o `src/agents/`). Fallback:
//! búsqueda de contenido `struct XxxAgent`/`impl XxxAgent` en los roots
//! permitidos.

use std::path::{Path, PathBuf};

/// snake_case de un CamelCase agent name.
fn to_snake(name: &str) -> String {
    let mut out = String::new();
    for (i, c) in name.chars().enumerate() {
        if c.is_uppercase() {
            if i > 0 {
                out.push('_');
            }
            out.push(c.to_ascii_lowercase());
        } else {
            out.push(c);
        }
    }
    out
}

/// Candidatos de path relativos al root para un agente.
fn candidates(root: &Path, agent: &str) -> Vec<PathBuf> {
    let snake = to_snake(agent);
    let v = vec![
        root.join("rust-autonomous-sidecar/src/subagents")
            .join(format!("{snake}.rs")),
        root.join("rust-autonomous-sidecar/src/agents")
            .join(format!("{snake}.rs")),
        root.join("rust-autonomous-sidecar/src/subagents")
            .join(format!("{snake}_agent.rs")),
        root.join("rust-autonomous-sidecar/src/agents")
            .join(format!("{snake}_agent.rs")),
    ];
    // Nombres sin sufijo Agent en archivo (p.ej. PatchAgent → patch.rs no,
    // pero DebtTrackerAgent → debt_tracker.rs ya cubierto por snake).
    v
}

/// Resuelve el archivo fuente de un agente. Devuelve path absoluto si
/// existe, o None si no se puede mapear (el agente puede vivir dentro de
/// mod.rs o en un módulo con otro nombre).
pub fn resolve_agent_file(root: &Path, agent: &str, allowed_roots: &[String]) -> Option<PathBuf> {
    for cand in candidates(root, agent) {
        if cand.exists() {
            return Some(cand);
        }
    }
    // Fallback: grep-lite por `struct <Agent>` en los roots permitidos.
    find_by_content(root, agent, allowed_roots)
}

/// Busca `<Agent>` como struct/impl en archivos .rs de los roots dados.
/// Limitado a primeros ~400 archivos para no colgar el arranque.
/// Fallback final: el nombre como string literal `"Agent"` — cubre
/// agentes que no son struct propio (p.ej. DuoOrchestrator vive como
/// `impl SubagentOrchestrator` en `subagents/duo/orchestrator.rs` y se
/// identifica por su `agent_name`).
fn find_by_content(root: &Path, agent: &str, allowed_roots: &[String]) -> Option<PathBuf> {
    let struct_needles = [
        format!("struct {agent}"),
        format!("impl {agent}"),
        format!("pub struct {agent}"),
    ];
    let quoted_needle = format!("\"{agent}\"");
    for crate_dir in allowed_roots {
        let base = root.join(crate_dir).join("src");
        if !base.exists() {
            continue;
        }
        let mut quoted_hit: Option<PathBuf> = None;
        let walker = walkdir::WalkDir::new(&base)
            .into_iter()
            .filter_map(|e| e.ok())
            .filter(|e| e.path().extension().map(|x| x == "rs").unwrap_or(false))
            .take(600);
        for entry in walker {
            let path = entry.path();
            let Ok(content) = std::fs::read_to_string(path) else {
                continue;
            };
            if struct_needles.iter().any(|n| content.contains(n.as_str())) {
                return Some(path.to_path_buf());
            }
            if quoted_hit.is_none() && content.contains(quoted_needle.as_str()) {
                quoted_hit = Some(path.to_path_buf());
            }
        }
        if quoted_hit.is_some() {
            return quoted_hit;
        }
    }
    None
}
