//! Repo scope — namespacing multi-repo del conocimiento del enjambre.
//!
//! El stack ByeBut (sidecars, battery, RAG, event bus) es infraestructura
//! compartida: cualquier repo puede delegar trabajo al swarm. Para que el
//! aprendizaje de cada codebase quede separado en el dataset canónico
//! (`.agents/training/canonical`, campo `repo` de cada record) y en los
//! eventos del bus, cada task puede declarar su repo.
//!
//! Resolución (en orden):
//! 1. `parameters.repo` / `workspace` / `project` / `repo_name` (string).
//! 2. `parameters.workspace_root` / `root` — se toma el nombre del último
//!    segmento del path (p.ej. `C:\...\ssgrok-workspace` → `ssgrok-workspace`).
//! 3. Las mismas keys dentro de `context`.
//! 4. `BYEBUT_REPO` del proceso (deployment dedicado a un repo).
//! 5. `None` → los consumidores aplican `repo_tag()` (default `byebut-remix`).
//!
//! Convención para callers: al ejecutar trabajo sobre otro repo, mandar
//! `"repo": "<nombre>"` (o `workspace_root`) en parameters/context del
//! request a `/api/v1/subagents/execute`.

use crate::subagents::Task;
use rust_shared_modules::learning::{record_repo, repo_tag, sanitize_repo, DEFAULT_REPO};
use serde_json::Value;

/// Keys de parameters/context que declaran el repo explícitamente.
const REPO_KEYS: &[&str] = &["repo", "workspace", "project", "repo_name"];
/// Keys que apuntan a la raíz del workspace — el repo es el dir nombre.
const ROOT_KEYS: &[&str] = &["workspace_root", "root", "repo_root"];

fn str_param<'a>(map: &'a std::collections::HashMap<String, Value>, keys: &[&str]) -> Option<&'a str> {
    keys.iter().find_map(|k| map.get(*k).and_then(|v| v.as_str()))
}

/// Repo declarado por el task (sin default). `None` = no declarado.
pub fn task_repo(task: &Task) -> Option<String> {
    for map in [Some(&task.parameters), task.context.as_ref()]
        .into_iter()
        .flatten()
    {
        // 1) repo explícito
        if let Some(raw) = str_param(map, REPO_KEYS) {
            if let Some(tag) = sanitize_repo(raw) {
                return Some(tag);
            }
        }
        // 2) workspace_root → basename del path
        if let Some(raw) = str_param(map, ROOT_KEYS) {
            let base = raw
                .trim_end_matches(['/', '\\'])
                .rsplit(['/', '\\'])
                .next()
                .unwrap_or("");
            if let Some(tag) = sanitize_repo(base) {
                return Some(tag);
            }
        }
    }
    None
}

/// Repo efectivo del task: declarado → `BYEBUT_REPO` → `byebut-remix`.
/// Es lo que se estampa en battery records, eventos y learnings.
pub fn resolved_repo(task: &Task) -> String {
    task_repo(task).unwrap_or_else(repo_tag)
}

/// Repo efectivo para producers que no tienen `Task` a mano (endpoints,
/// hooks con solo payload). Acepta un `repo` crudo ya resuelto o `None`.
pub fn resolve_optional(repo: Option<&str>) -> String {
    repo.and_then(sanitize_repo).unwrap_or_else(repo_tag)
}

/// Repo de un record JSONL ya persistido (records viejos sin `repo` =
/// `byebut-remix`). Re-export para consumidores que leen JSONL directo.
pub fn jsonl_repo(v: &serde_json::Value) -> String {
    record_repo(v)
}

/// Repo default del deployment (BYEBUT_REPO → byebut-remix). Atajo para
/// producers sin task ni repo declarado.
pub fn local_repo() -> String {
    repo_tag()
}

/// Constante pública para docs/tests.
pub const FALLBACK_REPO: &str = DEFAULT_REPO;
