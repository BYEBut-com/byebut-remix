//! WriteEngine — ejecutor unificado de escritura del workspace.
//!
//! Fusiona en una sola implementación las capacidades de PatchAgent
//! (edición quirúrgica search/replace) y WorkspaceWriterAgent/DocumentWriterAgent
//! (escritura total create/overwrite/append), más ops avanzadas:
//!
//! - `write`            — contenido completo (create | overwrite | append)
//! - `patch`            — edits `{search, replace}` con match único y EOL-tolerant
//! - `insert_after`     — inserta `content` después de la línea que contiene `anchor` (única)
//! - `insert_before`    — inserta `content` antes de la línea que contiene `anchor` (única)
//! - `replace_lines`    — reemplaza el rango 1-based inclusivo `[start_line, end_line]`
//! - `regex_replace`    — substitución por regex (exactamente 1 match, o `all: true`)
//!
//! A nivel plan:
//! - `dry_run`  — calcula contenidos finales + diff unificado SIN escribir ni backupear
//! - `verify`   — post-write: `codegen_verifier` (compila/parsea + preserva exports);
//!                si falla, revierte lo escrito (backup o delete). En dry_run corre
//!                solo la verificación de contenido (sin checks de disco).
//! - `atomic`   — default true: si CUALQUIER op falla, no se escribe nada.
//!                `atomic:false` escribe los archivos que staged limpio.
//!
//! El engine NUNCA inventa contenido: cada op trae su `content`/`edits` del
//! caller (PlanningAgent/Atenea, oráculo :8092, predictor :8087, pipeline).
//!
//! Policies de seguridad (se conserva el boundary de cada agente):
//! - `WritePolicy::Patch`     — paths relativos solamente, lista estricta de
//!   sensibles (incluye package.json, lockfiles, cargo.toml — el swarm no se
//!   auto-modifica build files).
//! - `WritePolicy::Workspace` — paths relativos o absolutos bajo el root,
//!   canonicalización anti-symlink, exclusión de componentes protegidos con
//!   excepción `supabase/migrations/*.sql` (schema del producto).
//!
//! Backups: content-addressed `.agents/data/patch_backups/<sha256>.bak` bajo
//! el root PRIMARIO (auditoría centralizada), first-write-wins — mismo
//! convenio que PatchAgent y DocumentWriterAgent; las entradas de rollback
//! usan el shape canónico `{file_path, backup, existed, target_workspace?}`
//! que consume `duo::orchestrator::apply_duo_rollback`.

use super::workspace_registry::{WorkspaceRegistry, PRIMARY_WORKSPACE};
use super::WriteMode;
use crate::event_hub::{publish_proposal_implemented, publish_write_intent};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::Instant;

// ── Límites ──────────────────────────────────────────────────────────────
const MAX_OPS_PER_PLAN: usize = 50;
const MAX_OPS_PER_FILE: usize = 20;
const MAX_PATCH_FILE_BYTES: u64 = 2 * 1024 * 1024;
const MAX_STAGED_BYTES: usize = 16 * 1024 * 1024;
const MAX_WRITE_CONTENT_BYTES: usize = 10 * 1024 * 1024;
const MAX_REGEX_PATTERN_BYTES: usize = 4 * 1024;
const DIFF_MAX_LINES: usize = 8_000;

// ── Policies ──────────────────────────────────────────────────────────────

/// Boundary de seguridad del agente que invoca al engine. Cada política
/// reproduce EXACTAMENTE las validaciones que el agente tenía antes de la
/// fusión — ningún agente gana ni pierde reach por usar el engine.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WritePolicy {
    /// PatchAgent: paths relativos, sin absolutos, sin traversal; lista
    /// estricta (incluye manifests/lockfiles).
    Patch,
    /// WorkspaceWriterAgent/DocumentWriterAgent (WriteScope::Workspace):
    /// relativo o absoluto bajo root con canonicalización; componentes
    /// protegidos + excepción supabase/migrations.
    Workspace,
    /// DocumentWriterAgent con allowlist explícita (WriteScope::AllowList):
    /// misma resolución que Workspace pero SIN check de componentes
    /// protegidos — la membresía en `allowed_abs` es el boundary.
    AllowList,
    /// ManifestApproved: habilita edición segura de manifests raíz
    /// (`package.json`, `Cargo.toml`, lockfiles, etc.) cuando el caller pide
    /// `allow_manifest_write: true` (o `BYEBUT_ALLOW_MANIFEST_WRITE=1`) y
    /// garantiza `dry_run: true` o (`verify: true` + `atomic: true`).
    /// Jamás permite `.env*`, `*secret*`, `*credential*`, `.git`, `.ssh`,
    /// `.pem`, `.key`, ni `config/policy_lists.json`.
    ManifestApproved,
}

// Listas de PatchAgent (estrictas — incluye manifests).
const PATCH_SENSITIVE_COMPONENTS: &[&str] = &[
    ".git", ".env", "node_modules", "target", "build", "dist", "secrets",
    "credentials", "migrations",
];
const PATCH_SENSITIVE_NAMES: &[&str] = &[
    "cargo.toml", "cargo.lock", "package.json", "package-lock.json",
    "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb", "go.mod",
    "go.sum", "pyproject.toml", "requirements.txt", "composer.json",
    "composer.lock",
];

// Listas de DocumentWriterAgent (Workspace scope).
const WS_PROTECTED_COMPONENTS: &[&str] = &[
    ".git", ".next", ".ssh", "node_modules", "private", "migrations", "target",
];
const WS_PROTECTED_EXTENSIONS: &[&str] = &[
    "crt", "cer", "der", "jks", "keystore", "key", "p12", "pem", "pfx",
];

// ── Ops ──────────────────────────────────────────────────────────────────

/// Operación de escritura ya parseada y normalizada.
#[derive(Debug, Clone)]
pub enum WriteOp {
    Write {
        path: String,
        content: String,
        mode: WriteMode,
    },
    Patch {
        path: String,
        edits: Vec<(String, String)>,
    },
    Insert {
        path: String,
        anchor: String,
        content: String,
        after: bool,
    },
    ReplaceLines {
        path: String,
        start_line: usize,
        end_line: usize,
        content: String,
    },
    RegexReplace {
        path: String,
        pattern: String,
        replacement: String,
        all: bool,
    },
}

impl WriteOp {
    fn path(&self) -> &str {
        match self {
            WriteOp::Write { path, .. }
            | WriteOp::Patch { path, .. }
            | WriteOp::Insert { path, .. }
            | WriteOp::ReplaceLines { path, .. }
            | WriteOp::RegexReplace { path, .. } => path,
        }
    }

    fn kind(&self) -> &'static str {
        match self {
            WriteOp::Write { .. } => "write",
            WriteOp::Patch { .. } => "patch",
            WriteOp::Insert { after: true, .. } => "insert_after",
            WriteOp::Insert { after: false, .. } => "insert_before",
            WriteOp::ReplaceLines { .. } => "replace_lines",
            WriteOp::RegexReplace { .. } => "regex_replace",
        }
    }
}

/// Plan completo: ops + flags de ejecución.
#[derive(Debug, Clone, Default)]
pub struct WritePlan {
    pub ops: Vec<WriteOp>,
    pub dry_run: bool,
    pub verify: bool,
    /// Default true cuando no se especifica.
    pub atomic: bool,
    pub atomic_explicit: bool,
    pub workspace: Option<String>,
    /// Id de propuesta para MultiAgentCapture (PatchAgent lo pasa).
    pub proposal_id: Option<String>,
    /// task_id para el evento write_intent.
    pub task_id: Option<String>,
    /// Opt-in explícito para editar manifests raíz (package.json, Cargo.toml, etc.).
    pub allow_manifest_write: bool,
    /// Precondiciones read-before-write: rel_path → sha256(hex) del
    /// contenido que el caller leyó (`parameters.expected_hashes`). Si
    /// una path está declarada, el archivo debe existir y su contenido
    /// actual debe matchear el hash — un write sobre un archivo que
    /// cambió desde la lectura se rechaza en staging, no en producción.
    pub expected_hashes: HashMap<String, String>,
}

impl WritePlan {
    pub fn is_atomic(&self) -> bool {
        self.atomic || !self.atomic_explicit
    }
}

// ── Resultado ────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize)]
pub struct FileOutcome {
    pub file_path: String,
    pub action: String,
    pub ops_applied: usize,
    pub bytes: usize,
    pub existed: bool,
    pub changed: bool,
    /// Diff unificado (solo si cambió y entra en DIFF_MAX_LINES).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub diff: Option<String>,
    /// (added, removed) a nivel líneas.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line_stats: Option<(usize, usize)>,
    /// Shape canónico para apply_duo_rollback.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rollback: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct WritePlanResult {
    pub success: bool,
    pub dry_run: bool,
    pub files: Vec<FileOutcome>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub verification: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    pub elapsed_ms: u64,
}

// ── Parsing de ops desde parameters (JSON plano, tolerante) ──────────────

fn pick_str<'a>(v: &'a Value, keys: &[&str]) -> Option<&'a str> {
    keys.iter()
        .find_map(|k| v.get(*k).and_then(|x| x.as_str()))
        .map(str::trim)
        .filter(|s| !s.is_empty())
}

fn normalize_edit(v: &Value) -> Option<(String, String)> {
    let search = pick_str(
        v,
        &[
            "search", "find", "old", "old_string", "original", "before",
            "original_content",
        ],
    )?;
    let replace = pick_str(
        v,
        &[
            "replace", "replace_with", "new", "new_string", "patched", "after",
            "patched_content", "replacement",
        ],
    )?;
    Some((search.to_string(), replace.to_string()))
}

fn parse_mode(v: Option<&Value>) -> WriteMode {
    match v.and_then(|m| m.as_str()).map(|s| s.to_ascii_lowercase()) {
        Some(m) if m == "create" => WriteMode::Create,
        Some(m) if m == "append" => WriteMode::Append,
        _ => WriteMode::Overwrite,
    }
}

/// Parsea UN objeto op. Acepta `op`/`type`/`kind` tag; también acepta la
/// forma legacy `{file_path, edits}` → patch y `{file_path, content, mode}`
/// → write para que los callers viejos puedan mandar `ops` sin tag.
fn op_from_value(v: &Value) -> Result<WriteOp, String> {
    let tag = pick_str(v, &["op", "type", "kind", "action"])
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    let path = pick_str(v, &["path", "file_path", "target", "file"]).ok_or_else(|| {
        "op requiere 'path' (o file_path)".to_string()
    })?;

    // Sin tag: inferir por campos presentes.
    let effective_tag = if tag.is_empty() {
        if v.get("edits").or_else(|| v.get("patches")).is_some() {
            "patch".to_string()
        } else if v.get("content").is_some() {
            "write".to_string()
        } else {
            return Err(format!("op sin tag 'op' ni campos reconocibles: {path}"));
        }
    } else {
        tag
    };

    match effective_tag.as_str() {
        "write" | "overwrite" | "create" | "append" => {
            let content = v
                .get("content")
                .and_then(|c| c.as_str())
                .ok_or_else(|| format!("op write requiere 'content': {path}"))?;
            Ok(WriteOp::Write {
                path: path.to_string(),
                content: content.to_string(),
                mode: parse_mode(v.get("mode")),
            })
        }
        "patch" | "edits" => {
            let edits_raw = v
                .get("edits")
                .or_else(|| v.get("patches"))
                .ok_or_else(|| format!("op patch requiere 'edits': {path}"))?;
            let items: Vec<&Value> = match edits_raw {
                Value::Array(a) => a.iter().collect(),
                Value::Object(_) => vec![edits_raw],
                _ => return Err(format!("'edits' debe ser array u objeto: {path}")),
            };
            if items.is_empty() || items.len() > MAX_OPS_PER_FILE {
                return Err(format!(
                    "edits debe tener entre 1 y {MAX_OPS_PER_FILE} elementos: {path}"
                ));
            }
            let edits = items
                .iter()
                .map(|e| normalize_edit(e).ok_or_else(|| format!("edit inválido en {path}: esperado {{search, replace}}")))
                .collect::<Result<Vec<_>, _>>()?;
            Ok(WriteOp::Patch {
                path: path.to_string(),
                edits,
            })
        }
        "insert_after" | "insert_before" => {
            let anchor = pick_str(v, &["anchor", "after_line", "before_line", "match"])
                .ok_or_else(|| format!("op {effective_tag} requiere 'anchor': {path}"))?;
            let content = v
                .get("content")
                .and_then(|c| c.as_str())
                .ok_or_else(|| format!("op {effective_tag} requiere 'content': {path}"))?;
            Ok(WriteOp::Insert {
                path: path.to_string(),
                anchor: anchor.to_string(),
                content: content.to_string(),
                after: effective_tag == "insert_after",
            })
        }
        "replace_lines" | "replace_range" => {
            let start_line = v
                .get("start_line")
                .or_else(|| v.get("start"))
                .and_then(|n| n.as_u64())
                .ok_or_else(|| format!("op replace_lines requiere 'start_line': {path}"))?
                as usize;
            let end_line = v
                .get("end_line")
                .or_else(|| v.get("end"))
                .and_then(|n| n.as_u64())
                .ok_or_else(|| format!("op replace_lines requiere 'end_line': {path}"))?
                as usize;
            let content = v
                .get("content")
                .and_then(|c| c.as_str())
                .ok_or_else(|| format!("op replace_lines requiere 'content': {path}"))?;
            Ok(WriteOp::ReplaceLines {
                path: path.to_string(),
                start_line,
                end_line,
                content: content.to_string(),
            })
        }
        "regex_replace" | "regex" => {
            let pattern = pick_str(v, &["pattern", "regex", "find_regex"])
                .ok_or_else(|| format!("op regex_replace requiere 'pattern': {path}"))?;
            if pattern.len() > MAX_REGEX_PATTERN_BYTES {
                return Err(format!("pattern supera {MAX_REGEX_PATTERN_BYTES} bytes: {path}"));
            }
            let replacement = v
                .get("replacement")
                .or_else(|| v.get("replace"))
                .and_then(|c| c.as_str())
                .ok_or_else(|| format!("op regex_replace requiere 'replacement': {path}"))?;
            let all = v
                .get("all")
                .and_then(|b| b.as_bool())
                .unwrap_or(false);
            Ok(WriteOp::RegexReplace {
                path: path.to_string(),
                pattern: pattern.to_string(),
                replacement: replacement.to_string(),
                all,
            })
        }
        other => Err(format!("op desconocida '{other}': {path}")),
    }
}

/// Construye un WritePlan desde `parameters` (el map JSON de la task).
/// Reconoce `ops[]` (plan unificado), o los formatos legacy:
/// - PatchAgent: `file_path` + `edits`/`patches` (+ proposal.* fallback lo
///   resuelve el caller antes de llegar acá).
/// - Writer:    `file_path` + `content` + `mode`.
pub fn plan_from_parameters(parameters: &serde_json::Map<String, Value>) -> Result<WritePlan, String> {
    let mut plan = WritePlan::default();
    plan.dry_run = parameters
        .get("dry_run")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    plan.verify = parameters
        .get("verify")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    plan.atomic_explicit = parameters.contains_key("atomic");
    plan.atomic = parameters
        .get("atomic")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    plan.workspace = parameters
        .get("target_workspace")
        .or_else(|| parameters.get("workspace"))
        .and_then(|v| v.as_str())
        .map(str::to_string);
    plan.proposal_id = parameters
        .get("proposal_id")
        .and_then(|v| v.as_str())
        .map(str::to_string);
    plan.task_id = parameters
        .get("task_id")
        .and_then(|v| v.as_str())
        .map(str::to_string);
    plan.allow_manifest_write = parameters
        .get("allow_manifest_write")
        .and_then(|v| v.as_bool())
        .unwrap_or_else(|| {
            matches!(
                std::env::var("BYEBUT_ALLOW_MANIFEST_WRITE")
                    .ok()
                    .as_deref(),
                Some("1") | Some("true") | Some("on")
            )
        });

    // Read-before-write: parameters.expected_hashes = { "path": "sha256hex" }.
    // Se parsea acá (antes de cualquier return) para que aplique a todas
    // las formas de ops (ops[], patch legacy, write legacy).
    if let Some(Value::Object(map)) = parameters.get("expected_hashes") {
        for (k, v) in map {
            if let Some(hex) = v.as_str() {
                if hex.len() == 64 && hex.chars().all(|c| c.is_ascii_hexdigit()) {
                    plan.expected_hashes.insert(k.clone(), hex.to_ascii_lowercase());
                }
            }
        }
    }

    if let Some(ops_val) = parameters.get("ops").or_else(|| parameters.get("operations")) {
        let items: Vec<&Value> = match ops_val {
            Value::Array(a) => a.iter().collect(),
            Value::Object(_) => vec![ops_val],
            _ => return Err("'ops' debe ser array u objeto".to_string()),
        };
        if items.is_empty() || items.len() > MAX_OPS_PER_PLAN {
            return Err(format!("ops debe tener entre 1 y {MAX_OPS_PER_PLAN} elementos"));
        }
        for item in items {
            plan.ops.push(op_from_value(item)?);
        }
        return Ok(plan);
    }

    // Formas legacy de un solo archivo.
    let file_path = ["file_path", "path"]
        .iter()
        .find_map(|k| parameters.get(*k).and_then(|v| v.as_str()))
        .map(str::trim)
        .filter(|s| !s.is_empty());
    if let Some(fp) = file_path {
        if let Some(edits_val) = parameters
            .get("edits")
            .or_else(|| parameters.get("patches"))
        {
            let fake = json!({
                "op": "patch",
                "path": fp,
                "edits": edits_val,
            });
            plan.ops.push(op_from_value(&fake)?);
            return Ok(plan);
        }
        if parameters.get("content").is_some() {
            let fake = json!({
                "op": "write",
                "path": fp,
                "content": parameters.get("content"),
                "mode": parameters.get("mode"),
            });
            plan.ops.push(op_from_value(&fake)?);
            return Ok(plan);
        }
    }

    Err("parameters requiere 'ops[]' o 'file_path' + ('edits'|'content')".to_string())
}

// ── Path resolution & policies ───────────────────────────────────────────

/// Valida componentes de un path RELATIVO para Policy::Patch o ManifestApproved.
fn validate_patch_relative_with_manifests(path: &str, allow_manifests: bool) -> Result<PathBuf, String> {
    let requested = Path::new(path);
    if requested.is_absolute()
        || requested
            .components()
            .any(|c| !matches!(c, Component::Normal(_)))
    {
        return Err(format!("file_path debe ser relativo sin traversal: {path}"));
    }
    let rel_norm = path.replace('\\', "/").to_ascii_lowercase();
    if rel_norm == "config/policy_lists.json" {
        return Err(format!("componente sensible rechazado: {path}"));
    }
    // Misma regla que codegen: manifests anidados (depth>=2) son
    // sub-crates nuevos — permitidos. En ManifestApproved se permiten
    // también manifests raíz y lockfiles (pero JAMÁS .env/secret/credential/.pem/.key).
    const NESTED_MANIFESTS: &[&str] = &[
        "cargo.toml", "package.json", "go.mod", "pyproject.toml",
        "composer.json", "deno.json", "deno.jsonc", "build.gradle",
        "build.gradle.kts", "pom.xml", "requirements.txt",
    ];
    let depth = requested.components().count();
    for component in requested.components() {
        let Component::Normal(name) = component else {
            return Err(format!("componente de ruta no permitido: {path}"));
        };
        let name = name.to_string_lossy().to_ascii_lowercase();
        let is_nested_manifest = depth >= 2 && NESTED_MANIFESTS.contains(&name.as_str());
        let is_approved_manifest = allow_manifests
            && (PATCH_SENSITIVE_NAMES.contains(&name.as_str()) || name.ends_with(".lock"));
        if name.starts_with(".env")
            || name.contains("secret")
            || name.contains("credential")
            || PATCH_SENSITIVE_COMPONENTS.contains(&name.as_str())
            || (!is_approved_manifest && PATCH_SENSITIVE_NAMES.contains(&name.as_str()) && !is_nested_manifest)
            || (!is_approved_manifest && name.ends_with(".lock"))
            || name.ends_with(".pem")
            || name.ends_with(".key")
        {
            return Err(format!("componente sensible rechazado: {path}"));
        }
    }
    Ok(requested.to_path_buf())
}

fn validate_patch_relative(path: &str) -> Result<PathBuf, String> {
    validate_patch_relative_with_manifests(path, false)
}

/// Check de componentes para Policy::Workspace sobre el path RELATIVO
/// (réplica de DocumentWriterAgent::is_allowed, scope Workspace).
fn workspace_path_allowed(rel: &Path) -> bool {
    let comps: Vec<String> = rel
        .components()
        .map(|c| c.as_os_str().to_string_lossy().to_ascii_lowercase())
        .collect();
    let is_supabase_migration = comps
        .windows(2)
        .any(|w| w[0] == "supabase" && w[1] == "migrations");
    for c in &comps {
        if (!is_supabase_migration && WS_PROTECTED_COMPONENTS.contains(&c.as_str()))
            || c.starts_with(".env")
            || c.contains("secret")
            || c.contains("credential")
        {
            return false;
        }
    }
    !rel
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| WS_PROTECTED_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
}

/// Resuelve un path de op a (rel_path, abs_path) bajo `root` según policy.
/// Para Workspace se permite path absoluto bajo el root (se strippea a rel
/// para reporting/rollback) y se canonicaliza el ancestro existente más
/// cercano (misma técnica que DocumentWriterAgent::resolve_path).
fn resolve_op_path(
    raw: &str,
    root: &Path,
    policy: WritePolicy,
) -> Result<(String, PathBuf), String> {
    match policy {
        WritePolicy::Patch => {
            let rel = validate_patch_relative(raw)?;
            let rel_str = rel.to_string_lossy().replace('\\', "/");
            Ok((rel_str, root.join(&rel)))
        }
        WritePolicy::ManifestApproved => {
            let rel = validate_patch_relative_with_manifests(raw, true)?;
            let rel_str = rel.to_string_lossy().replace('\\', "/");
            Ok((rel_str, root.join(&rel)))
        }
        WritePolicy::Workspace | WritePolicy::AllowList => {
            let requested = Path::new(raw);
            let candidate = if requested.is_absolute() {
                requested.to_path_buf()
            } else {
                root.join(requested)
            };

            // Canonicalizar ancestro existente más cercano (archivos nuevos
            // tienen padres inexistentes). El check starts_with atrapa
            // escapes por `..` y symlinks — misma técnica que
            // DocumentWriterAgent::resolve_path.
            let resolved = canonicalize_lenient(&candidate)?;
            if !resolved.starts_with(root) || resolved == root {
                return Err(format!("path queda fuera del workspace: {raw}"));
            }
            // El rel canónico puede diferir del pedido (symlinks) — usar el
            // resuelto para el check de política y el reporting.
            let rel_resolved = resolved.strip_prefix(root).map_err(|_| {
                format!("path queda fuera del workspace: {raw}")
            })?;
            if policy == WritePolicy::Workspace && !workspace_path_allowed(rel_resolved) {
                return Err(format!("componente sensible rechazado: {raw}"));
            }
            let rel_str = rel_resolved.to_string_lossy().replace('\\', "/");
            Ok((rel_str, resolved))
        }
    }
}

/// Canonicaliza `candidate` resolviendo el ancestro existente más cercano
/// (réplica de DocumentWriterAgent::resolve_path, rama NotFound).
fn canonicalize_lenient(candidate: &Path) -> Result<PathBuf, String> {
    match fs::symlink_metadata(candidate) {
        Ok(_) => candidate
            .canonicalize()
            .map_err(|e| format!("no se pudo canonicalizar {}: {e}", candidate.display())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            let mut missing: Vec<std::ffi::OsString> = Vec::new();
            let mut cursor = candidate;
            let ancestor = loop {
                match fs::symlink_metadata(cursor) {
                    Ok(_) => break cursor.canonicalize().map_err(|e2| {
                        format!("no se pudo canonicalizar {}: {e2}", cursor.display())
                    })?,
                    Err(e2) if e2.kind() == std::io::ErrorKind::NotFound => {
                        let name = cursor.file_name().ok_or_else(|| {
                            format!("path sin componente de archivo: {}", candidate.display())
                        })?;
                        missing.push(name.to_os_string());
                        cursor = cursor.parent().ok_or_else(|| {
                            format!("path sin directorio padre: {}", candidate.display())
                        })?;
                    }
                    Err(e2) => {
                        return Err(format!(
                            "no se pudo inspeccionar {}: {e2}",
                            cursor.display()
                        ))
                    }
                }
            };
            let mut resolved = ancestor;
            for comp in missing.iter().rev() {
                resolved.push(comp);
            }
            Ok(resolved)
        }
        Err(e) => Err(format!("no se pudo inspeccionar {}: {e}", candidate.display())),
    }
}

// ── Transformaciones de contenido (puras) ────────────────────────────────

/// Normalización EOL idéntica a PatchAgent: si el archivo es CRLF y el
/// search no tiene CR, se reintenta con CRLF (y viceversa).
fn eol_adjust<'a>(content: &str, search: &'a str, replace: &'a str) -> (String, String) {
    let crlf = "\r\n";
    let lf = "\n";
    let file_is_crlf = content.contains(crlf);
    if file_is_crlf && !search.contains('\r') {
        (
            search.replace(lf, crlf),
            replace.replace(lf, crlf),
        )
    } else if !file_is_crlf && search.contains(crlf) {
        (
            search.replace(crlf, lf),
            replace.replace(crlf, lf),
        )
    } else {
        (search.to_string(), replace.to_string())
    }
}

fn apply_patch_edits(content: &str, edits: &[(String, String)], path: &str) -> Result<String, String> {
    let mut out = content.to_string();
    for (i, (search_raw, replace_raw)) in edits.iter().enumerate() {
        if search_raw.is_empty() {
            return Err(format!("edit #{i}: 'search' vacío en {path}"));
        }
        let (search, replace) = eol_adjust(&out, search_raw, replace_raw);
        let occurrences = out.matches(search.as_str()).count();
        if occurrences != 1 {
            return Err(format!(
                "edit #{i}: 'search' aparece {occurrences} veces en {path} (debe ser exactamente 1)"
            ));
        }
        out = out.replacen(search.as_str(), replace.as_str(), 1);
    }
    Ok(out)
}

/// Divide contenido en líneas "reales" + flag de newline final.
/// `"a\nb\n"` → (["a","b"], true); `"a\nb"` → (["a","b"], false).
fn to_lines(content: &str) -> (Vec<String>, bool) {
    let trailing_nl = content.ends_with('\n');
    if content.is_empty() {
        return (Vec::new(), false);
    }
    // lines() descarta el \n final pero conserva líneas vacías
    // intermedias — el flag trailing_nl se usa al reconstruir.
    (content.lines().map(str::to_string).collect(), trailing_nl)
}

fn from_lines(lines: &[String], trailing_nl: bool) -> String {
    let mut s = lines.join("\n");
    if trailing_nl && !s.is_empty() {
        s.push('\n');
    }
    s
}

fn apply_insert(
    content: &str,
    anchor: &str,
    block: &str,
    after: bool,
    path: &str,
) -> Result<String, String> {
    if anchor.trim().is_empty() {
        return Err(format!("anchor vacío en {path}"));
    }
    let (mut lines, trailing_nl) = to_lines(content);
    let matches: Vec<usize> = lines
        .iter()
        .enumerate()
        .filter(|(_, l)| l.contains(anchor))
        .map(|(i, _)| i)
        .collect();
    if matches.len() != 1 {
        return Err(format!(
            "anchor aparece en {} líneas de {path} (debe ser exactamente 1)",
            matches.len()
        ));
    }
    let idx = matches[0];
    let (block_lines, _) = to_lines(block);
    let insert_at = if after { idx + 1 } else { idx };
    for (offset, l) in block_lines.into_iter().enumerate() {
        lines.insert(insert_at + offset, l);
    }
    Ok(from_lines(&lines, trailing_nl))
}

fn apply_replace_lines(
    content: &str,
    start_line: usize,
    end_line: usize,
    block: &str,
    path: &str,
) -> Result<String, String> {
    if start_line == 0 || end_line < start_line {
        return Err(format!(
            "rango inválido en {path}: [{start_line}, {end_line}]"
        ));
    }
    let (mut lines, trailing_nl) = to_lines(content);
    if start_line > lines.len() || end_line > lines.len() {
        return Err(format!(
            "rango [{start_line}, {end_line}] fuera de rango en {path} ({} líneas)",
            lines.len()
        ));
    }
    let (block_lines, _) = to_lines(block);
    lines.splice(start_line - 1..end_line, block_lines);
    Ok(from_lines(&lines, trailing_nl))
}

fn apply_regex_replace(
    content: &str,
    pattern: &str,
    replacement: &str,
    all: bool,
    path: &str,
) -> Result<String, String> {
    let re = regex::Regex::new(pattern)
        .map_err(|e| format!("regex inválido en {path}: {e}"))?;
    let count = re.find_iter(content).count();
    if !all && count != 1 {
        return Err(format!(
            "regex aparece {count} veces en {path} (debe ser exactamente 1; usar all:true para varias)"
        ));
    }
    if count == 0 {
        return Err(format!("regex no matchea nada en {path}"));
    }
    Ok(if all {
        re.replace_all(content, replacement).to_string()
    } else {
        re.replace(content, replacement).to_string()
    })
}

// ── Diff unificado (Myers O(ND), cap DIFF_MAX_LINES) ─────────────────────

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum DiffTag {
    Equal,
    Delete,
    Insert,
}

/// Diff de líneas estilo Myers con trace. Devuelve secuencia de
/// (tag, línea) en orden. None si excede DIFF_MAX_LINES.
fn myers_lines(a: &[String], b: &[String]) -> Option<Vec<(DiffTag, String)>> {
    let n = a.len();
    let m = b.len();
    if n + m > DIFF_MAX_LINES || n == 0 && m == 0 {
        return None;
    }
    let max = n + m;
    let offset = max as isize;
    let width = 2 * max + 1;
    let mut v = vec![0isize; width];
    let mut trace: Vec<Vec<isize>> = Vec::new();
    let mut found_d: Option<usize> = None;

    'outer: for d in 0..=max {
        trace.push(v.clone());
        let d_isize = d as isize;
        let mut k = -d_isize;
        while k <= d_isize {
            let ki = (k + offset) as usize;
            let mut x = if k == -d_isize
                || (k != d_isize && v[ki - 1] < v[ki + 1])
            {
                v[ki + 1]
            } else {
                v[ki - 1] + 1
            };
            let mut y = x - k;
            while (x as usize) < n && (y as usize) < m && a[x as usize] == b[y as usize] {
                x += 1;
                y += 1;
            }
            v[ki] = x;
            if x as usize >= n && y as usize >= m {
                found_d = Some(d);
                break 'outer;
            }
            k += 2;
        }
    }
    let d_found = found_d?;

    // Backtrack: trace[d] = V después de d-1 iteraciones.
    let mut ops_rev: Vec<(DiffTag, String)> = Vec::new();
    let (mut x, mut y) = (n as isize, m as isize);
    for d in (0..=d_found).rev() {
        let vprev = &trace[d];
        let k = x - y;
        let ki = (k + offset) as usize;
        let prev_k = if k == -(d as isize)
            || (k != d as isize && vprev[ki - 1] < vprev[ki + 1])
        {
            k + 1
        } else {
            k - 1
        };
        let pki = (prev_k + offset) as usize;
        let prev_x = vprev[pki];
        let prev_y = prev_x - prev_k;
        while x > prev_x && y > prev_y {
            ops_rev.push((DiffTag::Equal, a[(x - 1) as usize].clone()));
            x -= 1;
            y -= 1;
        }
        if d > 0 {
            if x == prev_x {
                ops_rev.push((DiffTag::Insert, b[(y - 1) as usize].clone()));
                y -= 1;
            } else {
                ops_rev.push((DiffTag::Delete, a[(x - 1) as usize].clone()));
                x -= 1;
            }
        }
    }
    ops_rev.reverse();
    Some(ops_rev)
}

/// Renderiza diff unificado con 3 líneas de contexto. Devuelve None si el
/// archivo supera DIFF_MAX_LINES.
pub fn unified_diff(old: &str, new: &str, path: &str) -> Option<(String, (usize, usize))> {
    let a: Vec<String> = old.lines().map(str::to_string).collect();
    let b: Vec<String> = new.lines().map(str::to_string).collect();
    let ops = myers_lines(&a, &b)?;

    let added = ops.iter().filter(|(t, _)| *t == DiffTag::Insert).count();
    let removed = ops.iter().filter(|(t, _)| *t == DiffTag::Delete).count();
    if added == 0 && removed == 0 {
        return Some((String::new(), (0, 0)));
    }

    // Índices de ops que son cambio (no Equal).
    let change_idx: Vec<usize> = ops
        .iter()
        .enumerate()
        .filter(|(_, (t, _))| *t != DiffTag::Equal)
        .map(|(i, _)| i)
        .collect();
    if change_idx.is_empty() {
        return Some((String::new(), (0, 0)));
    }

    const CTX: usize = 3;
    // Agrupar cambios en hunks con contexto.
    let mut hunks: Vec<(usize, usize)> = Vec::new(); // [start,end) en ops
    let mut cur_start = change_idx[0].saturating_sub(CTX);
    let mut cur_end = (change_idx[0] + CTX + 1).min(ops.len());
    for &ci in &change_idx[1..] {
        let hunk_start = ci.saturating_sub(CTX);
        let hunk_end = (ci + CTX + 1).min(ops.len());
        if hunk_start <= cur_end {
            cur_end = cur_end.max(hunk_end);
        } else {
            hunks.push((cur_start, cur_end));
            cur_start = hunk_start;
            cur_end = hunk_end;
        }
    }
    hunks.push((cur_start, cur_end));

    // Contadores de línea old/new para headers @@.
    let mut out = String::new();
    out.push_str(&format!("--- a/{path}\n+++ b/{path}\n"));
    // Precompute line numbers por índice de op.
    let mut op_old_ln = vec![0usize; ops.len() + 1];
    let mut op_new_ln = vec![0usize; ops.len() + 1];
    {
        let (mut ol, mut nl) = (1usize, 1usize);
        for (i, (t, _)) in ops.iter().enumerate() {
            op_old_ln[i] = ol;
            op_new_ln[i] = nl;
            match t {
                DiffTag::Equal => {
                    ol += 1;
                    nl += 1;
                }
                DiffTag::Delete => ol += 1,
                DiffTag::Insert => nl += 1,
            }
        }
        op_old_ln[ops.len()] = ol;
        op_new_ln[ops.len()] = nl;
    }

    for (hs, he) in hunks {
        let h_old_start = op_old_ln[hs];
        let h_new_start = op_new_ln[hs];
        let h_old_count = op_old_ln[he] - op_old_ln[hs];
        let h_new_count = op_new_ln[he] - op_new_ln[hs];
        out.push_str(&format!(
            "@@ -{},{} +{},{} @@\n",
            h_old_start, h_old_count, h_new_start, h_new_count
        ));
        for (t, line) in &ops[hs..he] {
            let prefix = match t {
                DiffTag::Equal => ' ',
                DiffTag::Delete => '-',
                DiffTag::Insert => '+',
            };
            out.push(prefix);
            out.push_str(line);
            out.push('\n');
        }
    }
    Some((out, (added, removed)))
}

// ── Engine ───────────────────────────────────────────────────────────────

pub struct WriteEngine {
    roots: WorkspaceRegistry,
    agent_name: String,
}

struct StagedFile {
    rel_path: String,
    abs_path: PathBuf,
    /// None = no existía en disco ni staged.
    original: Option<String>,
    staged: String,
    op_kinds: Vec<&'static str>,
    last_append_non_json: bool,
}

impl WriteEngine {
    pub fn new(roots: WorkspaceRegistry, agent_name: &str) -> Self {
        Self {
            roots,
            agent_name: agent_name.to_string(),
        }
    }

    /// Ejecuta un plan completo. Sync — todas las operaciones son fs local.
    pub fn execute(
        &self,
        plan: &WritePlan,
        policy: WritePolicy,
        allowed_abs: Option<&HashSet<PathBuf>>,
    ) -> WritePlanResult {
        let start = Instant::now();
        let elapsed = || start.elapsed().as_millis() as u64;

        if plan.ops.is_empty() {
            return WritePlanResult {
                success: false,
                dry_run: plan.dry_run,
                files: Vec::new(),
                verification: None,
                error: Some("plan sin ops".to_string()),
                elapsed_ms: elapsed(),
            };
        }

        // Agrupar ops por path preservando orden.
        let root = match self.roots.resolve(plan.workspace.as_deref()) {
            Ok(r) => r,
            Err(e) => {
                return WritePlanResult {
                    success: false,
                    dry_run: plan.dry_run,
                    files: Vec::new(),
                    verification: None,
                    error: Some(e),
                    elapsed_ms: elapsed(),
                }
            }
        };

        // Fase 1: staging — resolver paths y aplicar ops en memoria.
        // staged: rel_path → StagedFile (orden de inserción = orden de ops).
        let mut staged: HashMap<String, StagedFile> = HashMap::new();
        let mut file_errors: Vec<(String, String)> = Vec::new();

        for op in &plan.ops {
            let raw_path = op.path();
            let (rel_path, abs_path) = match resolve_op_path(raw_path, &root, policy) {
                Ok(v) => v,
                Err(e) => {
                    file_errors.push((raw_path.to_string(), e));
                    continue;
                }
            };
            // AllowList scope (DocumentWriterAgent con allowed_files):
            // el abs resuelto debe estar en la lista canónica.
            if let Some(allowed) = allowed_abs {
                let canon = canonicalize_lenient(&abs_path).unwrap_or_else(|_| abs_path.clone());
                if !allowed.contains(&canon) {
                    file_errors.push((
                        rel_path.clone(),
                        format!("archivo no autorizado para escritura: {raw_path}"),
                    ));
                    continue;
                }
            }

            // ¿Ya staged?
            if !staged.contains_key(&rel_path) {
                // Cargar original de disco (si existe y es archivo).
                let original = match fs::metadata(&abs_path) {
                    Ok(m) if m.is_file() => {
                        if m.len() > MAX_PATCH_FILE_BYTES {
                            file_errors.push((
                                rel_path.clone(),
                                format!("archivo supera {MAX_PATCH_FILE_BYTES} bytes: {rel_path}"),
                            ));
                            continue;
                        }
                        match fs::read_to_string(&abs_path) {
                            Ok(c) => Some(c),
                            Err(e) => {
                                file_errors.push((rel_path.clone(), format!("no se pudo leer {rel_path}: {e}")));
                                continue;
                            }
                        }
                    }
                    _ => None,
                };
                // Read-before-write: si el caller declaró el sha256 del
                // contenido leído, el disco debe coincidir exactamente.
                // Archivo inexistente con hash esperado → falla (el caller
                // cree que el archivo existe; escribir sería destructivo).
                if let Some(expected) = plan.expected_hashes.get(&rel_path) {
                    let actual = original.as_deref().map(|c| {
                        use sha2::Digest;
                        format!("{:x}", sha2::Sha256::digest(c.as_bytes()))
                    });
                    if actual.as_deref() != Some(expected.as_str()) {
                        file_errors.push((
                            rel_path.clone(),
                            format!(
                                "precondition failed: {rel_path} difiere del contenido leído (expected_hash {expected})"
                            ),
                        ));
                        continue;
                    }
                }
                staged.insert(
                    rel_path.clone(),
                    StagedFile {
                        rel_path: rel_path.clone(),
                        abs_path: abs_path.clone(),
                        original: original.clone(),
                        staged: original.clone().unwrap_or_default(),
                        op_kinds: Vec::new(),
                        last_append_non_json: false,
                    },
                );
            }

            let file = staged.get_mut(&rel_path).expect("staged insertado arriba");
            if file.op_kinds.len() >= MAX_OPS_PER_FILE {
                file_errors.push((
                    rel_path.clone(),
                    format!("máximo {MAX_OPS_PER_FILE} ops por archivo: {rel_path}"),
                ));
                continue;
            }

            // Aplicar op sobre file.staged.
            let result = match op {
                WriteOp::Write { content, mode, .. } => {
                    if content.len() > MAX_WRITE_CONTENT_BYTES {
                        Err(format!("contenido supera {MAX_WRITE_CONTENT_BYTES} bytes: {rel_path}"))
                    } else {
                        match mode {
                            WriteMode::Create => {
                                if file.original.is_some() || !file.op_kinds.is_empty() {
                                    Err(format!("archivo ya existe (mode Create): {rel_path}"))
                                } else {
                                    // Normalización pre-gate (DocumentWriterAgent).
                                    let normalized = normalize_write_content(content);
                                    file.staged = normalized;
                                    file.last_append_non_json = false;
                                    Ok(())
                                }
                            }
                            WriteMode::Overwrite => {
                                let normalized = normalize_write_content(content);
                                file.staged = normalized;
                                file.last_append_non_json = false;
                                Ok(())
                            }
                            WriteMode::Append => {
                                if file.original.is_none() && file.staged.is_empty() && file.op_kinds.is_empty() {
                                    // Append sobre archivo inexistente: mismo
                                    // comportamiento que DocumentWriterAgent
                                    // (read_to_string falla → error).
                                    Err(format!("append requiere archivo existente: {rel_path}"))
                                } else {
                                    let normalized = normalize_write_content(content);
                                    let is_json = rel_path
                                        .rsplit('.')
                                        .next()
                                        .map(|e| e.eq_ignore_ascii_case("json"))
                                        .unwrap_or(false);
                                    file.last_append_non_json = !is_json;
                                    if file.staged.is_empty() {
                                        file.staged = normalized;
                                    } else {
                                        let sep = usize::from(!file.staged.ends_with('\n'));
                                        if sep == 1 {
                                            file.staged.push('\n');
                                        }
                                        file.staged.push_str(&normalized);
                                    }
                                    Ok(())
                                }
                            }
                        }
                    }
                }
                WriteOp::Patch { edits, .. } => {
                    if file.original.is_none() && file.op_kinds.is_empty() {
                        Err(format!("patch requiere archivo existente: {rel_path}"))
                    } else {
                        apply_patch_edits(&file.staged, edits, &rel_path).map(|c| {
                            file.staged = c;
                        })
                    }
                }
                WriteOp::Insert { anchor, content, after, .. } => {
                    if file.original.is_none() && file.op_kinds.is_empty() {
                        Err(format!("insert requiere archivo existente: {rel_path}"))
                    } else {
                        apply_insert(&file.staged, anchor, content, *after, &rel_path).map(|c| {
                            file.staged = c;
                        })
                    }
                }
                WriteOp::ReplaceLines { start_line, end_line, content, .. } => {
                    if file.original.is_none() && file.op_kinds.is_empty() {
                        Err(format!("replace_lines requiere archivo existente: {rel_path}"))
                    } else {
                        apply_replace_lines(&file.staged, *start_line, *end_line, content, &rel_path)
                            .map(|c| file.staged = c)
                    }
                }
                WriteOp::RegexReplace { pattern, replacement, all, .. } => {
                    if file.original.is_none() && file.op_kinds.is_empty() {
                        Err(format!("regex_replace requiere archivo existente: {rel_path}"))
                    } else {
                        apply_regex_replace(&file.staged, pattern, replacement, *all, &rel_path)
                            .map(|c| file.staged = c)
                    }
                }
            };

            match result {
                Ok(()) => {
                    file.op_kinds.push(op.kind());
                    if file.staged.len() > MAX_STAGED_BYTES {
                        file_errors.push((
                            rel_path.clone(),
                            format!("contenido staged supera {MAX_STAGED_BYTES} bytes: {rel_path}"),
                        ));
                    }
                }
                Err(e) => file_errors.push((rel_path.clone(), e)),
            }
        }

        // Post-gate para Policy::Workspace (réplica DocumentWriterAgent):
        // ###FILE literal, trailing whitespace, JSON válido. Solo archivos
        // tocados por ops `write` — los edits no se penalizan por whitespace
        // legacy en regiones no tocadas.
        if policy == WritePolicy::Workspace || policy == WritePolicy::ManifestApproved {
            for file in staged.values() {
                if !file.op_kinds.iter().any(|k| *k == "write") {
                    continue;
                }
                let gate_target = if file.last_append_non_json {
                    // Append no-JSON: el gate valida solo lo agregado
                    // (DocumentWriterAgent::content_to_validate).
                    // Reconstruir el aporte: staged menos el original.
                    match &file.original {
                        Some(orig) if file.staged.starts_with(orig.as_str()) => {
                            file.staged[orig.len()..].trim_start_matches('\n').to_string()
                        }
                        _ => file.staged.clone(),
                    }
                } else {
                    file.staged.clone()
                };
                if let Err(e) =
                    super::document_writer_agent::DocumentWriterAgent::post_write_gate(
                        Path::new(&file.rel_path),
                        &gate_target,
                    )
                {
                    file_errors.push((file.rel_path.clone(), e));
                }
            }
        }

        // Determinar files escritos: staged SIN errores.
        let errored_paths: HashSet<&str> =
            file_errors.iter().map(|(p, _)| p.as_str()).collect();
        let clean: Vec<&StagedFile> = staged
            .values()
            .filter(|f| !errored_paths.contains(f.rel_path.as_str()))
            .collect();

        let any_error = !file_errors.is_empty();
        let will_write = if plan.is_atomic() {
            !any_error
        } else {
            !clean.is_empty()
        };

        // Dry-run: devolver outcomes con diff, sin escribir ni backupear.
        if plan.dry_run {
            let files_out: Vec<FileOutcome> = staged
                .values()
                .map(|f| {
                    let err = file_errors
                        .iter()
                        .find(|(p, _)| p == &f.rel_path)
                        .map(|(_, e)| e.clone());
                    let changed = f.original.as_deref() != Some(f.staged.as_str());
                    let (diff, stats) = if changed && err.is_none() {
                        match unified_diff(
                            f.original.as_deref().unwrap_or(""),
                            &f.staged,
                            &f.rel_path,
                        ) {
                            Some((d, (a, r))) => (Some(d).filter(|s| !s.is_empty()), Some((a, r))),
                            None => (None, None),
                        }
                    } else {
                        (None, None)
                    };
                    FileOutcome {
                        file_path: f.rel_path.clone(),
                        action: f.op_kinds.last().copied().unwrap_or("write").to_string(),
                        ops_applied: f.op_kinds.len(),
                        bytes: f.staged.len(),
                        existed: f.original.is_some(),
                        changed,
                        diff,
                        line_stats: stats,
                        rollback: None,
                        error: err,
                    }
                })
                .collect();

            // Verificación content-only en dry_run (sin checks de disco).
            let verification = if plan.verify {
                let written: Vec<(String, String)> = clean
                    .iter()
                    .map(|f| (f.rel_path.clone(), f.staged.clone()))
                    .collect();
                let baseline: Vec<(String, String)> = clean
                    .iter()
                    .filter_map(|f| f.original.as_ref().map(|o| (f.rel_path.clone(), o.clone())))
                    .collect();
                Some(match super::codegen_verifier::verify_content_only(&written, &baseline) {
                    Ok(()) => json!({"status": "passed", "mode": "content_only"}),
                    Err(e) => json!({"status": "failed", "mode": "content_only", "error": e}),
                })
            } else {
                None
            };

            let verify_failed = verification
                .as_ref()
                .and_then(|v| v.get("status"))
                .and_then(|s| s.as_str())
                == Some("failed");

            return WritePlanResult {
                success: !any_error && !verify_failed,
                dry_run: true,
                files: files_out,
                verification,
                error: if any_error {
                    Some(format!("{} error(es): {}", file_errors.len(),
                        file_errors.iter().map(|(p, e)| format!("{p}: {e}")).collect::<Vec<_>>().join(" | ")))
                } else if verify_failed {
                    Some("verificación content-only falló".to_string())
                } else {
                    None
                },
                elapsed_ms: elapsed(),
            };
        }

        if !will_write {
            return WritePlanResult {
                success: false,
                dry_run: false,
                files: Vec::new(),
                verification: None,
                error: Some(format!(
                    "plan abortado ({} error(es)): {}",
                    file_errors.len(),
                    file_errors
                        .iter()
                        .map(|(p, e)| format!("{p}: {e}"))
                        .collect::<Vec<_>>()
                        .join(" | ")
                )),
                elapsed_ms: elapsed(),
            };
        }

        // Fase 2: backups + escritura atómica por archivo.
        let targets: Vec<&StagedFile> = if plan.is_atomic() {
            staged.values().collect()
        } else {
            clean.into_iter().collect()
        };

        let mut written: Vec<(String, String, PathBuf, Option<String>)> = Vec::new();
        // (rel_path, staged_content, abs_path, original)
        let mut outcomes: Vec<FileOutcome> = Vec::new();
        let mut write_errors: Vec<String> = Vec::new();

        for f in &targets {
            // Backup del original (content-addressed, root primario) +
            // entrada de rollback canónica (existed:false para archivos
            // nuevos → apply_duo_rollback los elimina).
            let rollback = rollback_entry(
                &self.roots,
                f.original.as_deref(),
                &f.rel_path,
                plan.workspace.as_deref(),
            );
            match atomic_write(&f.abs_path, f.staged.as_bytes()) {
                Ok(()) => {
                    written.push((
                        f.rel_path.clone(),
                        f.staged.clone(),
                        f.abs_path.clone(),
                        f.original.clone(),
                    ));
                    let changed = f.original.as_deref() != Some(f.staged.as_str());
                    let (diff, stats) = if changed {
                        match unified_diff(
                            f.original.as_deref().unwrap_or(""),
                            &f.staged,
                            &f.rel_path,
                        ) {
                            Some((d, (a, r))) => (Some(d).filter(|s| !s.is_empty()), Some((a, r))),
                            None => (None, None),
                        }
                    } else {
                        (None, None)
                    };
                    outcomes.push(FileOutcome {
                        file_path: f.rel_path.clone(),
                        action: f.op_kinds.last().copied().unwrap_or("write").to_string(),
                        ops_applied: f.op_kinds.len(),
                        bytes: f.staged.len(),
                        existed: f.original.is_some(),
                        changed,
                        diff,
                        line_stats: stats,
                        rollback: Some(rollback.clone()),
                        error: None,
                    });
                    publish_write_intent(
                        &self.agent_name,
                        &f.rel_path,
                        plan.task_id.as_deref().unwrap_or(""),
                    );
                }
                Err(e) => {
                    write_errors.push(format!("{}: {e}", f.rel_path));
                    outcomes.push(FileOutcome {
                        file_path: f.rel_path.clone(),
                        action: f.op_kinds.last().copied().unwrap_or("write").to_string(),
                        ops_applied: f.op_kinds.len(),
                        bytes: 0,
                        existed: f.original.is_some(),
                        changed: false,
                        diff: None,
                        line_stats: None,
                        rollback: None,
                        error: Some(e),
                    });
                }
            }
        }

        // En modo non-atomic los archivos con error de staging no entran a
        // `targets`, pero igual se reportan como outcomes con error.
        for (path, err) in &file_errors {
            if !outcomes.iter().any(|o| &o.file_path == path) {
                outcomes.push(FileOutcome {
                    file_path: path.clone(),
                    action: "error".to_string(),
                    ops_applied: 0,
                    bytes: 0,
                    existed: staged
                        .get(path)
                        .map(|f| f.original.is_some())
                        .unwrap_or(false),
                    changed: false,
                    diff: None,
                    line_stats: None,
                    rollback: None,
                    error: Some(err.clone()),
                });
            }
        }

        // Si la escritura falló a mitad (non-atomic) o verify está on:
        // verify post-write con rollback automático.
        let mut verification: Option<Value> = None;
        let mut success = write_errors.is_empty() && file_errors.is_empty();

        if plan.verify && !written.is_empty() {
            let written_pairs: Vec<(String, String)> = written
                .iter()
                .map(|(p, c, _, _)| (p.clone(), c.clone()))
                .collect();
            let baseline_pairs: Vec<(String, String)> = written
                .iter()
                .filter_map(|(p, _, _, o)| o.as_ref().map(|orig| (p.clone(), orig.clone())))
                .collect();
            match super::codegen_verifier::verify_written_files_at(
                &written_pairs,
                &baseline_pairs,
                &root,
            ) {
                Ok(()) => {
                    verification = Some(json!({"status": "passed"}));
                }
                Err(e) => {
                    // Revertir todo lo escrito (restore backup / delete new).
                    let (restored, errors) = rollback_written(&self.roots, &outcomes);
                    verification = Some(json!({
                        "status": "failed",
                        "error": e,
                        "rolled_back": restored.len(),
                        "rollback_errors": errors,
                    }));
                    success = false;
                }
            }
        }

        // proposal_implemented (MultiAgentCapture) — mismo evento que
        // PatchAgent publicaba.
        if success {
            if let Some(pid) = &plan.proposal_id {
                let total_ops: usize = outcomes.iter().map(|o| o.ops_applied).sum();
                publish_proposal_implemented(
                    &self.agent_name,
                    pid,
                    &format!("ops_applied={total_ops} files={}", outcomes.len()),
                );
            }
        }

        let verify_error = verification
            .as_ref()
            .and_then(|v| v.get("error"))
            .and_then(|e| e.as_str())
            .map(|e| format!("verificación post-write falló: {e}"));
        WritePlanResult {
            success,
            dry_run: false,
            files: outcomes,
            verification,
            error: if success {
                None
            } else {
                let mut parts: Vec<String> = Vec::new();
                if !file_errors.is_empty() {
                    parts.push(format!(
                        "{} error(es) de plan: {}",
                        file_errors.len(),
                        file_errors
                            .iter()
                            .map(|(p, e)| format!("{p}: {e}"))
                            .collect::<Vec<_>>()
                            .join(" | ")
                    ));
                }
                if !write_errors.is_empty() {
                    parts.push(format!("errores de escritura: {}", write_errors.join(" | ")));
                }
                if let Some(ve) = verify_error {
                    parts.push(ve);
                }
                if parts.is_empty() {
                    Some("plan falló".to_string())
                } else {
                    Some(parts.join(" | "))
                }
            },
            elapsed_ms: elapsed(),
        }
    }
}

/// Normalización pre-gate de DocumentWriterAgent: trim_end por línea,
/// preservando newline final.
fn normalize_write_content(content: &str) -> String {
    let had_trailing_newline = content.ends_with('\n');
    let mut normalized = content
        .lines()
        .map(str::trim_end)
        .collect::<Vec<_>>()
        .join("\n");
    if had_trailing_newline && !normalized.is_empty() {
        normalized.push('\n');
    }
    normalized
}

/// Entrada de rollback canónica para apply_duo_rollback:
/// `{file_path, backup?, existed, target_workspace?}`. Para archivos
/// nuevos (`original: None`) → `existed:false` sin backup (rollback =
/// delete). Para existentes → backup content-addressed
/// `.agents/data/patch_backups/<sha256>.bak` bajo el root PRIMARIO
/// (auditoría centralizada), first-write-wins.
fn rollback_entry(
    roots: &WorkspaceRegistry,
    original: Option<&str>,
    rel_path: &str,
    workspace: Option<&str>,
) -> Value {
    let mut obj = json!({
        "file_path": rel_path,
        "existed": original.is_some(),
    });
    if let Some(ws) = workspace.filter(|w| *w != PRIMARY_WORKSPACE) {
        obj["target_workspace"] = json!(ws);
    }
    let Some(content) = original else {
        return obj;
    };
    use sha2::{Digest, Sha256};
    let hash = format!("{:x}", Sha256::digest(content.as_bytes()));
    let rel = format!(".agents/data/patch_backups/{hash}.bak");
    let path = roots.primary().join(&rel);
    if !path.exists() {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if fs::write(&path, content.as_bytes()).is_err() {
            // Sin backup no hay rollback posible — se omite la key para
            // que apply_duo_rollback lo salte (existed&&backup vacío).
            return obj;
        }
    }
    obj["backup"] = json!(rel);
    obj
}

/// Escritura atómica temp+rename preservando permisos (réplica de
/// DocumentWriterAgent::atomic_overwrite). Acepta bytes crudos — los
/// backups pueden contener contenido no-UTF8.
fn atomic_write(target: &Path, content: &[u8]) -> Result<(), String> {
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("no se pudo crear directorio padre: {e}"))?;
    }
    let file_name = target
        .file_name()
        .ok_or_else(|| "path sin nombre de archivo".to_string())?;
    let tmp = target.with_file_name(format!(
        ".{}.{}.tmp",
        file_name.to_string_lossy(),
        uuid::Uuid::new_v4()
    ));
    let write_result = (|| -> std::io::Result<()> {
        let mut f = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp)?;
        if let Ok(meta) = fs::metadata(target) {
            let _ = f.set_permissions(meta.permissions());
        }
        use std::io::Write;
        f.write_all(content)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, target)
    })();
    if let Err(e) = write_result {
        let _ = fs::remove_file(&tmp);
        return Err(format!("falló escritura atómica: {e}"));
    }
    Ok(())
}

/// Rollback de archivos escritos por verify-failure: restore backup o
/// delete si el archivo no existía. Devuelve (restaurados, errores).
fn rollback_written(roots: &WorkspaceRegistry, outcomes: &[FileOutcome]) -> (Vec<Value>, Vec<Value>) {
    let mut restored = Vec::new();
    let mut errors = Vec::new();
    for o in outcomes {
        let rollback = o.rollback.as_ref();
        if o.existed && rollback.and_then(|r| r.get("backup")).is_none() {
            // No hay backup → no se puede restaurar; reportar.
            errors.push(json!({"file_path": o.file_path, "error": "sin backup para rollback"}));
            continue;
        }
        let ws_opt = rollback
            .and_then(|r| r.get("target_workspace"))
            .and_then(|w| w.as_str());
        let target_root = match roots.resolve(ws_opt) {
            Ok(r) => r,
            Err(e) => {
                errors.push(json!({"file_path": o.file_path, "error": e}));
                continue;
            }
        };
        // file_path es relativo con componentes Normales (resolve_op_path
        // lo garantiza para ambas policies).
        let target = target_root.join(&o.file_path);
        let result = if o.existed {
            let bk_rel = rollback
                .and_then(|r| r.get("backup"))
                .and_then(|b| b.as_str())
                .unwrap_or("");
            fs::read(roots.primary().join(bk_rel))
                .map_err(|e| format!("backup ilegible: {e}"))
                .and_then(|bytes| atomic_write(&target, &bytes))
        } else {
            match fs::remove_file(&target) {
                Ok(()) => Ok(()),
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
                Err(e) => Err(format!("falló delete: {e}")),
            }
        };
        match result {
            Ok(()) => restored.push(json!({"file_path": o.file_path})),
            Err(e) => errors.push(json!({"file_path": o.file_path, "error": e})),
        }
    }
    (restored, errors)
}


#[cfg(test)]
mod tests {
    use super::*;

    fn temp_root() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("write_engine_{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn engine(root: &Path) -> WriteEngine {
        WriteEngine::new(WorkspaceRegistry::single(root), "TestWriter")
    }

    fn plan(ops: Vec<WriteOp>) -> WritePlan {
        WritePlan {
            ops,
            ..WritePlan::default()
        }
    }

    #[test]
    fn patch_op_applies_and_backups() {
        let dir = temp_root();
        fs::write(dir.join("a.txt"), "hello world").unwrap();
        let eng = engine(&dir);
        let p = plan(vec![WriteOp::Patch {
            path: "a.txt".into(),
            edits: vec![("world".into(), "byebut".into())],
        }]);
        let res = eng.execute(&p, WritePolicy::Patch, None);
        assert!(res.success, "{:?}", res.error);
        assert_eq!(fs::read_to_string(dir.join("a.txt")).unwrap(), "hello byebut");
        let rb = &res.files[0].rollback.as_ref().unwrap();
        assert_eq!(rb["existed"], json!(true));
        assert!(dir.join(rb["backup"].as_str().unwrap()).exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn write_ops_create_overwrite_append() {
        let dir = temp_root();
        fs::write(dir.join("b.txt"), "base\n").unwrap();
        let eng = engine(&dir);
        let p = plan(vec![
            WriteOp::Write {
                path: "new.md".into(),
                content: "# Title\n".into(),
                mode: WriteMode::Create,
            },
            WriteOp::Write {
                path: "b.txt".into(),
                content: "tail\n".into(),
                mode: WriteMode::Append,
            },
        ]);
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(res.success, "{:?}", res.error);
        assert_eq!(fs::read_to_string(dir.join("new.md")).unwrap(), "# Title\n");
        assert_eq!(fs::read_to_string(dir.join("b.txt")).unwrap(), "base\ntail\n");
        let new_rb = res
            .files
            .iter()
            .find(|f| f.file_path == "new.md")
            .and_then(|f| f.rollback.as_ref())
            .unwrap();
        assert_eq!(new_rb["existed"], json!(false));
        assert!(new_rb.get("backup").is_none());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn create_mode_fails_on_existing() {
        let dir = temp_root();
        fs::write(dir.join("c.txt"), "x").unwrap();
        let eng = engine(&dir);
        let p = plan(vec![WriteOp::Write {
            path: "c.txt".into(),
            content: "y".into(),
            mode: WriteMode::Create,
        }]);
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(!res.success);
        assert_eq!(fs::read_to_string(dir.join("c.txt")).unwrap(), "x");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn insert_after_and_before_unique_anchor() {
        let dir = temp_root();
        fs::write(dir.join("d.txt"), "one\ntwo\nthree\n").unwrap();
        let eng = engine(&dir);
        let p = plan(vec![
            WriteOp::Insert {
                path: "d.txt".into(),
                anchor: "two".into(),
                content: "TWO-HERE\n".into(),
                after: true,
            },
            WriteOp::Insert {
                path: "d.txt".into(),
                anchor: "three".into(),
                content: "BEFORE-THREE\n".into(),
                after: false,
            },
        ]);
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(res.success, "{:?}", res.error);
        assert_eq!(
            fs::read_to_string(dir.join("d.txt")).unwrap(),
            "one\ntwo\nTWO-HERE\nBEFORE-THREE\nthree\n"
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn insert_rejects_ambiguous_anchor() {
        let dir = temp_root();
        fs::write(dir.join("e.txt"), "foo\nfoo\n").unwrap();
        let eng = engine(&dir);
        let p = plan(vec![WriteOp::Insert {
            path: "e.txt".into(),
            anchor: "foo".into(),
            content: "x\n".into(),
            after: true,
        }]);
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(!res.success);
        assert!(res.error.unwrap().contains("aparece en 2 líneas"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn replace_lines_range() {
        let dir = temp_root();
        fs::write(dir.join("f.txt"), "l1\nl2\nl3\nl4\n").unwrap();
        let eng = engine(&dir);
        let p = plan(vec![WriteOp::ReplaceLines {
            path: "f.txt".into(),
            start_line: 2,
            end_line: 3,
            content: "NEW-A\nNEW-B".into(),
        }]);
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(res.success, "{:?}", res.error);
        assert_eq!(
            fs::read_to_string(dir.join("f.txt")).unwrap(),
            "l1\nNEW-A\nNEW-B\nl4\n"
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn regex_replace_single_and_all() {
        let dir = temp_root();
        fs::write(dir.join("g.txt"), "v1 v1 v1\n").unwrap();
        let eng = engine(&dir);
        let p = plan(vec![WriteOp::RegexReplace {
            path: "g.txt".into(),
            pattern: "v1".into(),
            replacement: "v2".into(),
            all: false,
        }]);
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(!res.success);
        let p = plan(vec![WriteOp::RegexReplace {
            path: "g.txt".into(),
            pattern: "v1".into(),
            replacement: "v2".into(),
            all: true,
        }]);
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(res.success, "{:?}", res.error);
        assert_eq!(fs::read_to_string(dir.join("g.txt")).unwrap(), "v2 v2 v2\n");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn dry_run_produces_diff_without_writing() {
        let dir = temp_root();
        fs::write(dir.join("h.txt"), "alpha\nbeta\ngamma\n").unwrap();
        let eng = engine(&dir);
        let mut p = plan(vec![WriteOp::Patch {
            path: "h.txt".into(),
            edits: vec![("beta".into(), "BETA\nDELTA".into())],
        }]);
        p.dry_run = true;
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(res.success, "{:?}", res.error);
        assert!(res.dry_run);
        assert_eq!(fs::read_to_string(dir.join("h.txt")).unwrap(), "alpha\nbeta\ngamma\n");
        let f = &res.files[0];
        assert!(f.changed);
        assert!(f.diff.is_some());
        assert_eq!(f.line_stats, Some((2, 1)));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn atomic_plan_aborts_everything_on_error() {
        let dir = temp_root();
        fs::write(dir.join("ok.txt"), "a\n").unwrap();
        fs::write(dir.join("bad.txt"), "b\n").unwrap();
        let eng = engine(&dir);
        let p = plan(vec![
            WriteOp::Patch {
                path: "ok.txt".into(),
                edits: vec![("a".into(), "A".into())],
            },
            WriteOp::Patch {
                path: "bad.txt".into(),
                edits: vec![("NOEXISTE".into(), "x".into())],
            },
        ]);
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(!res.success);
        assert_eq!(fs::read_to_string(dir.join("ok.txt")).unwrap(), "a\n");
        assert!(!dir.join(".agents/data/patch_backups").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn non_atomic_writes_clean_files() {
        let dir = temp_root();
        fs::write(dir.join("ok.txt"), "a\n").unwrap();
        fs::write(dir.join("bad.txt"), "b\n").unwrap();
        let eng = engine(&dir);
        let mut p = plan(vec![
            WriteOp::Patch {
                path: "ok.txt".into(),
                edits: vec![("a".into(), "A".into())],
            },
            WriteOp::Patch {
                path: "bad.txt".into(),
                edits: vec![("NOEXISTE".into(), "x".into())],
            },
        ]);
        p.atomic = false;
        p.atomic_explicit = true;
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(!res.success);
        assert_eq!(fs::read_to_string(dir.join("ok.txt")).unwrap(), "A\n");
        assert_eq!(fs::read_to_string(dir.join("bad.txt")).unwrap(), "b\n");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn ops_compose_on_same_file() {
        let dir = temp_root();
        fs::write(dir.join("i.txt"), "start\nend\n").unwrap();
        let eng = engine(&dir);
        let p = plan(vec![
            WriteOp::Insert {
                path: "i.txt".into(),
                anchor: "start".into(),
                content: "middle\n".into(),
                after: true,
            },
            WriteOp::Patch {
                path: "i.txt".into(),
                edits: vec![("end".into(), "END!".into())],
            },
        ]);
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(res.success, "{:?}", res.error);
        assert_eq!(fs::read_to_string(dir.join("i.txt")).unwrap(), "start\nmiddle\nEND!\n");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn patch_policy_rejects_manifests_workspace_allows() {
        let dir = temp_root();
        fs::write(dir.join("package.json"), "{}").unwrap();
        let eng = engine(&dir);
        let p = plan(vec![WriteOp::Write {
            path: "package.json".into(),
            content: "{\"a\":1}".into(),
            mode: WriteMode::Overwrite,
        }]);
        let res = eng.execute(&p, WritePolicy::Patch, None);
        assert!(!res.success);
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(res.success, "{:?}", res.error);
        assert_eq!(fs::read_to_string(dir.join("package.json")).unwrap(), "{\"a\":1}");
        let p2 = plan(vec![WriteOp::Write {
            path: ".env".into(),
            content: "X=1".into(),
            mode: WriteMode::Create,
        }]);
        assert!(!eng.execute(&p2, WritePolicy::Workspace, None).success);
        assert!(!eng.execute(&p2, WritePolicy::Patch, None).success);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn dry_run_verify_flags_json() {
        let dir = temp_root();
        let eng = engine(&dir);
        let mut p = plan(vec![WriteOp::Write {
            path: "bad.json".into(),
            content: "{invalid".into(),
            mode: WriteMode::Create,
        }]);
        p.dry_run = true;
        p.verify = true;
        let res = eng.execute(&p, WritePolicy::Workspace, None);
        assert!(!res.success, "json inválido debe fallar verify content-only");
        assert!(!dir.join("bad.json").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn plan_from_parameters_legacy_forms() {
        let mut m = serde_json::Map::new();
        m.insert("file_path".into(), json!("x.rs"));
        m.insert("edits".into(), json!([{"find": "a", "replace_with": "b"}]));
        let p = plan_from_parameters(&m).unwrap();
        assert_eq!(p.ops.len(), 1);
        match &p.ops[0] {
            WriteOp::Patch { path, edits } => {
                assert_eq!(path, "x.rs");
                assert_eq!(edits, &vec![("a".to_string(), "b".to_string())]);
            }
            _ => panic!("esperaba Patch"),
        }

        let mut m = serde_json::Map::new();
        m.insert("file_path".into(), json!("doc.md"));
        m.insert("content".into(), json!("# hi"));
        m.insert("mode".into(), json!("Append"));
        let p = plan_from_parameters(&m).unwrap();
        match &p.ops[0] {
            WriteOp::Write { mode, .. } => assert_eq!(*mode, WriteMode::Append),
            _ => panic!("esperaba Write"),
        }

        let mut m = serde_json::Map::new();
        m.insert(
            "ops".into(),
            json!([
                {"op": "insert_after", "path": "a.txt", "anchor": "foo", "content": "bar\n"},
                {"op": "regex_replace", "file_path": "b.txt", "pattern": "x+", "replacement": "y", "all": true},
                {"op": "replace_lines", "path": "c.txt", "start": 1, "end": 2, "content": "z"}
            ]),
        );
        let p = plan_from_parameters(&m).unwrap();
        assert_eq!(p.ops.len(), 3);
        assert!(matches!(p.ops[0], WriteOp::Insert { after: true, .. }));
        assert!(matches!(p.ops[1], WriteOp::RegexReplace { all: true, .. }));
        assert!(matches!(p.ops[2], WriteOp::ReplaceLines { start_line: 1, end_line: 2, .. }));

        let m = serde_json::Map::new();
        assert!(plan_from_parameters(&m).is_err());
    }

    #[test]
    fn unified_diff_basic() {
        let old = "a\nb\nc\n";
        let new = "a\nB\nc\nd\n";
        let (diff, (added, removed)) = unified_diff(old, new, "f.txt").unwrap();
        assert!(diff.contains("-b"));
        assert!(diff.contains("+B"));
        assert!(diff.contains("+d"));
        assert_eq!(added, 2);
        assert_eq!(removed, 1);
        let (d2, s2) = unified_diff(old, old, "f.txt").unwrap();
        assert!(d2.is_empty());
        assert_eq!(s2, (0, 0));
    }

    #[test]
    fn unified_diff_pure_insert_and_delete() {
        let (d, (a, r)) = unified_diff("", "x\n", "f").unwrap();
        assert_eq!((a, r), (1, 0));
        assert!(d.contains("+x"));
        let (d, (a, r)) = unified_diff("x\n", "", "f").unwrap();
        assert_eq!((a, r), (0, 1));
        assert!(d.contains("-x"));
    }

    #[test]
    fn manifest_approved_allows_package_json_with_safe_guardrails() {
        let dir = temp_root();
        fs::write(dir.join("package.json"), "{\"name\":\"demo\"}\n").unwrap();
        let eng = engine(&dir);

        // Policy::Patch normal debe seguir bloqueando package.json raíz
        let p_patch = plan(vec![WriteOp::Patch {
            path: "package.json".into(),
            edits: vec![("\"demo\"".into(), "\"demo2\"".into())],
        }]);
        assert!(!eng.execute(&p_patch, WritePolicy::Patch, None).success);

        // ManifestApproved sí permite package.json, pero sigue bloqueando .env y policy_lists.json
        let mut p_ok = plan(vec![WriteOp::Patch {
            path: "package.json".into(),
            edits: vec![("\"demo\"".into(), "\"demo2\"".into())],
        }]);
        p_ok.verify = true;
        let res = eng.execute(&p_ok, WritePolicy::ManifestApproved, None);
        assert!(res.success, "ManifestApproved debe editar package.json: {:?}", res.error);
        assert!(fs::read_to_string(dir.join("package.json")).unwrap().contains("\"demo2\""));

        for blocked in [".env", ".env.local", "config/policy_lists.json", "secrets/key.pem"] {
            let p_bad = plan(vec![WriteOp::Write {
                path: blocked.into(),
                content: "X=1".into(),
                mode: WriteMode::Overwrite,
            }]);
            assert!(
                !eng.execute(&p_bad, WritePolicy::ManifestApproved, None).success,
                "ManifestApproved nunca debe permitir {blocked}"
            );
        }

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn expected_hashes_enforces_read_before_write() {
        use sha2::Digest;
        let dir = temp_root();
        fs::write(dir.join("a.txt"), "hello world").unwrap();
        let eng = engine(&dir);

        // Hash correcto → escribe.
        let good = format!("{:x}", sha2::Sha256::digest(b"hello world"));
        let mut p_ok = plan(vec![WriteOp::Write {
            path: "a.txt".into(),
            content: "hello byebut".into(),
            mode: WriteMode::Overwrite,
        }]);
        p_ok.expected_hashes.insert("a.txt".into(), good);
        assert!(eng.execute(&p_ok, WritePolicy::Patch, None).success);

        // Hash stale (archivo cambió desde la lectura) → precondition fail.
        fs::write(dir.join("a.txt"), "hello byebut").unwrap();
        let mut p_bad = plan(vec![WriteOp::Write {
            path: "a.txt".into(),
            content: "pwned".into(),
            mode: WriteMode::Overwrite,
        }]);
        p_bad.expected_hashes.insert(
            "a.txt".into(),
            format!("{:x}", sha2::Sha256::digest(b"contenido-que-yano-existe")),
        );
        let res = eng.execute(&p_bad, WritePolicy::Patch, None);
        assert!(!res.success);
        // El archivo nunca llega a staging → no hay FileOutcome; el error
        // va en result.error junto al resto de file_errors.
        assert!(
            res.error.as_deref().unwrap_or("").contains("precondition failed"),
            "esperaba precondition failed en result.error: {:?}",
            res.error
        );
        assert_eq!(fs::read_to_string(dir.join("a.txt")).unwrap(), "hello byebut");

        // Archivo inexistente con hash esperado → fail (el caller cree
        // que existe; un Create no debe pasar por precondition).
        let mut p_new = plan(vec![WriteOp::Write {
            path: "new.txt".into(),
            content: "x".into(),
            mode: WriteMode::Create,
        }]);
        p_new.expected_hashes.insert("new.txt".into(), "0".repeat(64));
        assert!(!eng.execute(&p_new, WritePolicy::Patch, None).success);

        let _ = fs::remove_dir_all(&dir);
    }
}
