//! DocFreshnessAgent — auditor de frescura de documentación canónica y
//! resurrección de learnings dormidos.
//!
//! Cierra el problema "los docs datados quedan stale y nadie se entera":
//! AGENTS.md, roadmaps y docs de `docs/` son snapshots manuales con fecha
//! de "última revisión" que derivan del disco. Este agente:
//!
//! - `mode=docs`: inventaria los docs canónicos (`AGENTS.md` + `docs/*.md`
//!   recientes), extrae la fecha más reciente declarada en cada uno, la
//!   compara contra la actividad real del repo (git log) y emite un
//!   freshness score + suggested_actions (addendum, rescan, archivar).
//! - `mode=learnings`: escanea `.agents/training/canonical/self_generated/*.jsonl`
//!   y detecta learnings de alta confianza que llevan N días sin tocar —
//!   "conocimiento en el olvido" que el battery regulator debería
//!   resurfacer.
//! - `mode=full` (default): ambos + verificación de referencias
//!   (sidecars/puertos mencionados en docs vs dirs/puertos reales) +
//!   reporte JSON en `reports/doc-freshness-<ts>.json` + record al
//!   battery (:8087, dominio `docs:freshness`).
//!
//! Determinista: NO usa LLM — toda la evidencia es git/archivo/disco.
//! Seguro: nunca lee valores de .env ni secretos; solo fechas, paths y
//! conteos.
//!
//! Config:
//! - `DOC_FRESHNESS_SCHEMA_PATH` — no aplica; lista de docs canónicos
//!   extra hardcodeada + `DOC_FRESHNESS_EXTRA_DOCS` (CSV de paths).
//! - `DOC_FRESHNESS_MAX_DOCS` — tope de docs auditados (default 200).
//! - `DOC_FRESHNESS_STALE_DAYS` — días sin revisión para marcar stale
//!   (default 30).
//! - `DOC_FRESHNESS_DORMANT_DAYS` — días sin actividad para learning
//!   dormido (default 30).
//! - Parámetros del task: `mode`, `write_report` (bool),
//!   `max_docs`, `stale_days`, `dormant_days`, `include_git` (bool,
//!   default true — si false usa solo mtime del filesystem).

use crate::hidden_command::hidden_command;
use super::document_writer_agent::DocumentWriterAgent;
use super::workspace_registry::task_root;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::Instant;

const REPORTS_DIR: &str = "reports";
const CANONICAL_DOCS: &[&str] = &["AGENTS.md"];
const CANONICAL_DOC_GLOBS_DIRS: &[&str] = &["docs"];
const LEARNINGS_DIR_REL: &str = ".agents/training/canonical/self_generated";
const DEFAULT_MAX_DOCS: usize = 400;
const DEFAULT_STALE_DAYS: i64 = 30;
const DEFAULT_DORMANT_DAYS: i64 = 30;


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

fn param_i64(task: &Task, name: &str, default: i64) -> i64 {
    task.parameters
        .get(name)
        .and_then(|v| v.as_i64())
        .unwrap_or(default)
}

fn env_flag_off(name: &str) -> bool {
    std::env::var(name)
        .map(|v| matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(false)
}

fn env_flag_on(name: &str) -> bool {
    std::env::var(name)
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "on" | "1" | "true" | "yes" | "apply"
            )
        })
        .unwrap_or(false)
}

// ─── Fechas ────────────────────────────────────────────────────────────

fn today_utc() -> chrono::NaiveDate {
    chrono::Utc::now().date_naive()
}

/// Extrae la fecha YYYY-MM-DD más reciente mencionada en el texto.
/// UTF-8 safe: trabaja sobre char_indices, nunca slicing de bytes.
fn latest_date_in_text(text: &str) -> Option<chrono::NaiveDate> {
    let mut best: Option<chrono::NaiveDate> = None;
    for (i, c) in text.char_indices() {
        if !c.is_ascii_digit() {
            continue;
        }
        // Tomar los próximos 10 chars desde i (seguro en boundary).
        let window: String = text[i..].chars().take(10).collect();
        let bytes = window.as_bytes();
        if bytes.len() < 10 {
            continue;
        }
        // YYYY-MM-DD exacto
        if bytes[4] == b'-' && bytes[7] == b'-' {
            let candidate = &window[..10];
            let parts: Vec<&str> = candidate.split('-').collect();
            if parts.len() == 3 {
                if let (Ok(y), Ok(m), Ok(d)) = (
                    parts[0].parse::<i32>(),
                    parts[1].parse::<u32>(),
                    parts[2].parse::<u32>(),
                ) {
                    if let Some(date) = chrono::NaiveDate::from_ymd_opt(y, m, d) {
                        if best.is_none_or(|b| date > b) {
                            best = Some(date);
                        }
                    }
                }
            }
        }
    }
    best
}

fn days_between(a: chrono::NaiveDate, b: chrono::NaiveDate) -> i64 {
    (b - a).num_days()
}

// ─── Git helpers ───────────────────────────────────────────────────────

/// `git log -1 --format=%cs -- <path>` → fecha del último commit que tocó
/// el archivo. None si git falla o el archivo no está trackeado.
fn git_last_commit_date(workspace: &Path, rel_path: &str) -> Option<chrono::NaiveDate> {
    let out = hidden_command("git")
        .args(["log", "-1", "--format=%cs", "--", rel_path])
        .current_dir(workspace)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
    chrono::NaiveDate::parse_from_str(&s, "%Y-%m-%d").ok()
}

/// Cantidad de commits en los últimos `days` días (actividad del repo).
fn git_commits_since(workspace: &Path, days: i64) -> Option<i64> {
    let since = (today_utc() - chrono::Duration::days(days)).to_string();
    let out = hidden_command("git")
        .args(["rev-list", "--count", &format!("--since={}", since), "HEAD"])
        .current_dir(workspace)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    String::from_utf8_lossy(&out.stdout)
        .trim()
        .parse::<i64>()
        .ok()
}

// ─── Inventario de docs ────────────────────────────────────────────────

fn collect_doc_candidates(workspace: &Path, max_docs: usize) -> Vec<PathBuf> {
    let mut docs: Vec<PathBuf> = Vec::new();
    for rel in CANONICAL_DOCS {
        let p = workspace.join(rel);
        if p.is_file() {
            docs.push(p);
        }
    }
    // docs/**/*.md hasta 1 nivel de subdirectorio (MANUALES/, adr/,
    // decisions/, audits/ son doctrina viva — quedaban fuera del audit).
    // Se excluyen dirs archive/_archive: documentan historia, no claims
    // vigentes. Todos los candidatos compiten por mtime desc global.
    for dir_rel in CANONICAL_DOC_GLOBS_DIRS {
        let dir = workspace.join(dir_rel);
        let mut md_files: Vec<PathBuf> = Vec::new();
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for e in entries.filter_map(|e| e.ok()) {
                let p = e.path();
                if p.is_file()
                    && p.extension().map(|x| x == "md").unwrap_or(false)
                {
                    md_files.push(p);
                    continue;
                }
                if p.is_dir() {
                    let name = e.file_name().to_string_lossy().to_lowercase();
                    if name.contains("archive") || name.starts_with('_') {
                        continue;
                    }
                    if let Ok(sub) = std::fs::read_dir(&p) {
                        for se in sub.filter_map(|s| s.ok()) {
                            let sp = se.path();
                            if sp.is_file()
                                && sp.extension().map(|x| x == "md").unwrap_or(false)
                            {
                                md_files.push(sp);
                            }
                        }
                    }
                }
            }
        }
        md_files.sort_by_key(|p| {
            std::fs::metadata(p)
                .and_then(|m| m.modified())
                .ok()
        });
        md_files.reverse();
        docs.extend(md_files);
    }
    // DOC_FRESHNESS_EXTRA_DOCS: CSV de paths extra.
    if let Ok(csv) = std::env::var("DOC_FRESHNESS_EXTRA_DOCS") {
        for rel in csv.split(',').map(|s| s.trim()).filter(|s| !s.is_empty()) {
            let p = workspace.join(rel);
            if p.is_file() && !docs.contains(&p) {
                docs.push(p);
            }
        }
    }
    docs.truncate(max_docs);
    docs
}

struct DocAudit {
    path: String,
    declared_date: Option<chrono::NaiveDate>,
    git_date: Option<chrono::NaiveDate>,
    mtime_date: Option<chrono::NaiveDate>,
    effective_date: Option<chrono::NaiveDate>,
    age_days: Option<i64>,
    stale: bool,
    repo_active_after: bool,
    missing_date: bool,
    broken_refs: Vec<String>,
    unverified_claims: Vec<String>,
}

/// Dirs del workspace SIN "sidecar" en el nombre (los servicios son casi
/// todos `*-sidecar`; estos pocos se chequean por nombre exacto).
const EXTRA_KNOWN_DIRS: &[&str] = &[
    "byebut-lab",
    "rust-shared-modules",
    "rust-dev-core-gateway",
    "rust-device-agent",
    "rust-intelligent-cache",
    "rust-patent-forge",
];

/// Nombres de proceso PM2 / binarios cargo — NO son directorios del
/// workspace pero aparecen en docs legítimamente (RUNBOOK, STATE, POWER).
/// `byebut-sidecar` es el bin del monolito rust-sidecar, `byebut-sidecar-l1`
/// el nombre pm2, etc. Verificado 2026-12-08: sin esta lista el checker
/// reportaba ~20 `dir_inexistente` falsos.
const KNOWN_SERVICE_NAMES: &[&str] = &[
    "byebut-sidecar",
    "byebut-sidecar-l1",
    "byebut-autonomous-sidecar",
    "byebut-prediction-sidecar",
    "byebut-game-dev-sidecar",
    "byebut-llm-sidecar",
    "byebut-media-sidecar",
    "byebut-sidecar-core",
    "byebut-ws-server",
    "byebut-dev-gateway",
    "byebut-api",
    "byebut-landing",
    "byebut-scribe",
];

/// Un token es referencia-a-directorio solo si parece un dir del
/// workspace: kebab-case minúscula, sin underscores (los `*_sidecar` son
/// módulos Rust, no dirs), conteniendo "sidecar" o siendo un dir conocido
/// exacto. `byebut-*` sin "sidecar" (mistral, remix, com, chain-node…)
/// son modelos/repos/dominios — verificarlos era ruido puro.
fn looks_like_workspace_dir(token: &str) -> bool {
    if token.contains('_')
        || token != token.to_lowercase()
        || token.ends_with("sidecars")
        || !token.contains('-')
    {
        return false;
    }
    EXTRA_KNOWN_DIRS.contains(&token)
        || ((token.starts_with("rust-") || token.starts_with("byebut-"))
            && token.contains("sidecar"))
}

/// Verifica referencias baratas: nombres `rust-*-sidecar`/`byebut-*` y
/// `:PUERTO` mencionados en el doc contra dirs reales y puertos declarados
/// (start-all-sidecars.ps1 + docker-compose + .env).
fn verify_doc_references(workspace: &Path, text: &str) -> Vec<String> {
    let mut broken = Vec::new();

    // Dirs mencionados que no existen en el workspace.
    let mut seen_dirs = std::collections::BTreeSet::new();
    for token in text.split(|c: char| !(c.is_ascii_alphanumeric() || c == '-' || c == '_')) {
        if !looks_like_workspace_dir(token) || !seen_dirs.insert(token.to_string()) {
            continue;
        }
        if KNOWN_SERVICE_NAMES.contains(&token) {
            continue;
        }
        let is_known = EXTRA_KNOWN_DIRS.contains(&token)
            || workspace.join(token).is_dir();
        if !is_known {
            broken.push(format!("dir_inexistente:{}", token));
        }
    }

    // Puertos declarados: ps1 de sidecars + compose + .env (los servicios
    // no-sidecar como Express :8082 también son válidos).
    let mut declared_ports = std::collections::BTreeSet::new();
    let ps1 = workspace.join("scripts/setup/start-all-sidecars.ps1");
    if let Ok(ps1_text) = std::fs::read_to_string(&ps1) {
        for line in ps1_text.lines() {
            if let Some(idx) = line.find("Port = ") {
                let rest = &line[idx + 7..];
                let num: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
                if !num.is_empty() {
                    declared_ports.insert(num);
                }
            }
        }
    }
    for extra in ["docker-compose.yml", ".env"] {
        if let Ok(extra_text) = std::fs::read_to_string(workspace.join(extra)) {
            let chars = extra_text.char_indices().peekable();
            for (i, c) in chars {
                if c != ':' {
                    continue;
                }
                let rest = &extra_text[i + 1..];
                let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
                // Solo puertos de 4 dígitos seguidos de fin/no-dígito.
                if digits.len() == 4
                    && rest[4..].chars().next().is_none_or(|c| !c.is_ascii_digit())
                {
                    declared_ports.insert(digits);
                }
            }
        }
    }
    // ecosystem.config.cjs declara los puertos pm2 como env ('PORT': '3102',
    // '--port 3100', WS_PORT/GATEWAY_PORT...). Solo líneas con "port" para
    // no tragarnos números de config ajenos.
    if let Ok(ecosystem) = std::fs::read_to_string(workspace.join("ecosystem.config.cjs")) {
        for line in ecosystem.lines() {
            if !line.to_lowercase().contains("port") {
                continue;
            }
            let mut num_start: Option<usize> = None;
            for (i, c) in line.char_indices() {
                if c.is_ascii_digit() {
                    if num_start.is_none() {
                        num_start = Some(i);
                    }
                } else if let Some(s) = num_start.take() {
                    let digits = &line[s..i];
                    if digits.len() == 4 {
                        declared_ports.insert(digits.to_string());
                    }
                }
            }
            if let Some(s) = num_start {
                let digits = &line[s..];
                if digits.len() == 4 {
                    declared_ports.insert(digits.to_string());
                }
            }
        }
    }
    let mut mentioned = std::collections::BTreeSet::new();
    for (i, c) in text.char_indices() {
        if c != ':' {
            continue;
        }
        let rest = &text[i + 1..];
        let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
        if digits.len() == 4 {
            mentioned.insert(digits);
        }
    }
    // Solo reportar puertos "de sidecar" (8000-8999) no declarados.
    for port in mentioned {
        if port.starts_with('8') && !declared_ports.contains(&port) {
            broken.push(format!("puerto_no_declarado:{}", port));
        }
    }

    broken.sort();
    broken.dedup();
    broken.truncate(10);
    broken
}

// ─── Verificación de claims de contenido ───────────────────────────────
//
// verify_doc_references cubre dirs/puertos. Esto verifica el resto de las
// claims chequeables de forma determinista (sin LLM):
// - paths del repo mencionados (backticks o tokens con extensión conocida)
// - `npm run <script>` contra package.json
// - rutas /dashboard/*, /admin/internal/*, /ide/* contra facts.json
// - env vars BYEBUT_* contra .env.example + ecosystem.config.cjs + .env
// Solo se reporta cuando el ancla existe (top-dir conocido, grupo de rutas
// presente en facts.json, etc.) — nunca se adivina sobre repos externos.

/// Top-level dirs del workspace que un path-reference puede reclamar.
/// Si el top-dir no existe en disco, el token se ignora (repo externo,
/// ej. BYEBUT_WORKSPACE_ROOTS).
fn claim_top_dir(token: &str) -> Option<&str> {
    let top = token.split('/').next()?;
    const KNOWN: &[&str] = &[
        "docs", "scripts", "server", "landing-next", "supabase",
        ".agents", ".harness", ".devin", "device-agent", "_attic",
        "rust-sidecar", "rust-sidecar-core", "rust-shared-modules",
        "rust-autonomous-sidecar", "rust-prediction-sidecar",
        "rust-llm-sidecar", "rust-game-dev-sidecar", "rust-media-sidecar",
        "rust-dev-core-gateway", "rust-device-agent", "rust-intelligent-cache",
        "rust-patent-forge", "landing", "shared",
    ];
    if KNOWN.contains(&top) {
        return Some(top);
    }
    // Cualquier rust-*/byebut-* dir real del workspace también vale.
    if (top.starts_with("rust-") || top.starts_with("byebut-")) && top.contains('-') {
        return Some(top);
    }
    None
}

const CLAIM_PATH_EXTS: &[&str] = &[
    "md", "rs", "ts", "tsx", "js", "jsx", "mjs", "cjs", "py", "json",
    "jsonl", "yml", "yaml", "toml", "sql", "ps1", "sh", "css", "html",
    "env", "example", "lock", "txt", "csv",
];

fn clean_claim_token(raw: &str) -> Option<String> {
    let mut t = raw.trim().trim_matches(|c| matches!(c, '`' | '"' | '\'' | '(' | ')' | '[' | ']' | '{' | '}' | '<' | '>' | ',' | ';' | '|' | '*'));
    // Quitar anchors y refs de línea: path.md#sección, file.rs:123
    if let Some(idx) = t.find('#') {
        t = &t[..idx];
    }
    // :digits al final = línea; cortar solo si hay '/' antes (evita URLs)
    if let Some(idx) = t.rfind(':') {
        let tail = &t[idx + 1..];
        if !tail.is_empty() && tail.chars().all(|c| c.is_ascii_digit()) && t.contains('/') {
            t = &t[..idx];
        }
    }
    t = t.trim_end_matches('/');
    if t.is_empty() || t.contains("://") || t.contains(char::is_whitespace) || t.contains('$') {
        return None;
    }
    // Extensión conocida O termina en '/' (dir ref).
    let is_dir_ref = raw.trim_end().ends_with('/');
    let has_ext = t.rsplit('.').next().map(|e| CLAIM_PATH_EXTS.contains(&e)).unwrap_or(false);
    if !has_ext && !is_dir_ref {
        return None;
    }
    if !t.contains('/') {
        return None;
    }
    Some(t.to_string())
}

/// Fuentes de verdad contra las que se verifican los claims de contenido
/// de un doc. Se construyen UNA vez por ejecución (antes cada doc leía
/// package.json/.env/facts.json con rutas relativas al cwd del proceso —
/// que es rust-autonomous-sidecar/, no la raíz del repo — y todo script
/// npm legítimo salía flaggeado como inexistente).
struct ClaimSources {
    npm_scripts: std::collections::HashSet<String>,
    routes: Option<Value>,
    env_vars: std::collections::HashSet<String>,
}

fn build_claim_sources(workspace: &Path) -> ClaimSources {
    let mut npm_scripts = std::collections::HashSet::new();
    if let Ok(pkg) = std::fs::read_to_string(workspace.join("package.json")) {
        if let Ok(v) = serde_json::from_str::<Value>(&pkg) {
            if let Some(scripts) = v.get("scripts").and_then(|s| s.as_object()) {
                for k in scripts.keys() {
                    npm_scripts.insert(k.clone());
                }
            }
        }
    }

    let routes = std::fs::read_to_string(workspace.join(".harness/facts.json"))
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v.get("routes").cloned());

    let mut env_vars = std::collections::HashSet::new();
    // .env* — solo nombres de clave, nunca valores.
    for f in [".env", ".env.example", ".env.local", "server/.env", "server/.env.example"] {
        if let Ok(text) = std::fs::read_to_string(workspace.join(f)) {
            for line in text.lines() {
                let line = line.trim();
                if line.starts_with('#') {
                    continue;
                }
                if let Some((k, _)) = line.split_once('=') {
                    let k = k.trim();
                    if !k.is_empty() && k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
                        env_vars.insert(k.to_string());
                    }
                }
            }
        }
    }
    // ecosystem.config.cjs — claves del bloque env (KEY: 'value').
    if let Ok(text) = std::fs::read_to_string(workspace.join("ecosystem.config.cjs")) {
        // Identificadores UPPER_SNAKE seguidos de ':'
        let bytes = text.as_bytes();
        let mut i = 0;
        while i < bytes.len() {
            if bytes[i].is_ascii_uppercase() || bytes[i] == b'_' {
                let start = i;
                while i < bytes.len()
                    && (bytes[i].is_ascii_uppercase()
                        || bytes[i].is_ascii_digit()
                        || bytes[i] == b'_')
                {
                    i += 1;
                }
                let name = &text[start..i];
                if name.len() >= 5 {
                    let rest = text[i..].trim_start();
                    if rest.starts_with(':') {
                        env_vars.insert(name.to_string());
                    }
                }
            } else {
                i += 1;
            }
        }
    }

    ClaimSources {
        npm_scripts,
        routes,
        env_vars,
    }
}

fn verify_doc_claims(workspace: &Path, text: &str, sources: &ClaimSources) -> Vec<String> {
    let mut broken = Vec::new();
    let mut seen = std::collections::BTreeSet::new();

    // 1) Paths del repo: backticks primero (mayor precisión), luego tokens
    //    bare con extensión conocida.
    let mut candidates: Vec<String> = Vec::new();
    // Backtick spans
    let mut rest = text;
    while let Some(start) = rest.find('`') {
        let after = &rest[start + 1..];
        if let Some(end) = after.find('`') {
            candidates.push(after[..end].to_string());
            rest = &after[end + 1..];
        } else {
            break;
        }
    }
    // Bare tokens (whitespace/punct delimitados)
    for tok in text.split(|c: char| {
        c.is_whitespace() || matches!(c, '`' | '"' | '\'' | '(' | ')' | '[' | ']' | '{' | '}' | '<' | '>' | ',' | ';')
    }) {
        candidates.push(tok.to_string());
    }

    let mut path_claims = 0usize;
    for raw in candidates {
        let Some(token) = clean_claim_token(&raw) else { continue };
        // Placeholders de template (docs/trace/YYYY-MM-DD-x.md, <slug>) no
        // son claims verificables — son patrones, no paths reales.
        if token.contains("YYYY") || token.contains("..") {
            continue;
        }
        // Solo paths con top-dir conocido del workspace.
        let Some(top) = claim_top_dir(&token) else { continue };
        let top_exists = workspace.join(top).exists();
        // rust-*/byebut-* que no existen en disco se reportan igual:
        // en docs de ESTE repo son refs a dirs fantasma/retirados
        // (rust-sidecar-core-shadow, byebut-app...). El resto de tops
        // desconocidos se ignora (posible repo externo).
        let phantom_top = !top_exists
            && (top.starts_with("rust-") || top.starts_with("byebut-"));
        if !top_exists && !phantom_top {
            continue;
        }
        if path_claims >= 15 {
            break;
        }
        if seen.insert(format!("path:{}", token)) && !workspace.join(&token).exists() {
            path_claims += 1;
            broken.push(format!("claim_path_inexistente:{}", token));
        }
    }

    // 2) `npm run <script>` / npm run <script>
    let npm_set = &sources.npm_scripts;
    for (idx, _) in text.match_indices("npm run ") {
        let rest = &text[idx + 8..];
        let name: String = rest
            .chars()
            .take_while(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-' || *c == ':')
            .collect();
        if !name.is_empty() && seen.insert(format!("npm:{}", name)) && !npm_set.contains(&name) {
            broken.push(format!("claim_npm_script_inexistente:{}", name));
        }
    }

    // 3) Rutas de frontend contra facts.json (solo si el grupo existe).
    if let Some(routes) = &sources.routes {
        for (prefix, group) in [
            ("/dashboard/", "dashboard"),
            ("/admin/internal/", "admin_internal"),
            ("/ide/", "ide"),
        ] {
            let mut search_from = 0;
            while let Some(idx) = text[search_from..].find(prefix) {
                let abs = search_from + idx;
                let rest = &text[abs + prefix.len()..];
                let seg: String = rest
                    .chars()
                    .take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
                    .collect();
                search_from = abs + prefix.len();
                if seg.is_empty() || !seen.insert(format!("route:{}{}", prefix, seg)) {
                    continue;
                }
                let known = routes
                    .get(group)
                    .and_then(|g| g.as_array())
                    .map(|arr| {
                        arr.iter().any(|v| {
                            v.as_str()
                                .map(|s| {
                                    s.trim_matches(|c| {
                                        c == '[' || c == ']' || c == '(' || c == ')'
                                    }) == seg.as_str()
                                })
                                .unwrap_or(false)
                        })
                    })
                    .unwrap_or(false);
                if routes.get(group).is_some() && !known {
                    broken.push(format!("claim_ruta_inexistente:{}{}", prefix, seg));
                }
            }
        }
    }

    // 4) Env vars BYEBUT_* no declaradas en ningún lado.
    let env_set = &sources.env_vars;
    let mut env_seen = std::collections::BTreeSet::new();
    let mut chars = text.char_indices().peekable();
    while let Some((i, c)) = chars.next() {
        if c == 'B' && text[i..].starts_with("BYEBUT_") {
            let name: String = text[i..]
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric() || *c == '_')
                .collect();
            if name.len() > 7 && env_seen.insert(name.clone()) && !env_set.contains(&name) {
                broken.push(format!("claim_env_no_declarada:{}", name));
            }
        }
    }

    finalize_claims(broken)
}

fn finalize_claims(mut broken: Vec<String>) -> Vec<String> {
    broken.sort();
    broken.dedup();
    broken.truncate(15);
    broken
}

/// Remueve los bloques "## Auditoría de frescura — <fecha> (DocFreshnessAgent)"
/// generados por apply_addendums. Sin esto, el propio marcador (que contiene
/// la fecha de hoy) falsearía `declared_date`/`mtime` y el doc dejaría de
/// ser stale — el addendum enmascararía la desactualización real.
fn strip_generated_addendums(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut skipping = false;
    for line in text.lines() {
        if line.contains("## Auditoría de frescura") {
            skipping = true;
            continue;
        }
        if skipping {
            let t = line.trim_start();
            if t.starts_with('>') || t.is_empty() {
                continue;
            }
            skipping = false;
        }
        out.push_str(line);
        out.push('\n');
    }
    out
}

fn audit_doc(
    workspace: &Path,
    path: &Path,
    include_git: bool,
    stale_days: i64,
    sources: &ClaimSources,
) -> DocAudit {
    let rel = path
        .strip_prefix(workspace)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/");
    let text = std::fs::read_to_string(path).unwrap_or_default();
    let head: String = text.chars().take(60_000).collect();
    // Auditar sobre el texto SIN los addendums generados: las fechas que
    // declara el contenido humano/código son las que miden frescura.
    let head_clean = strip_generated_addendums(&head);
    let declared_date = latest_date_in_text(&head_clean);
    let mtime_date = std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| {
            chrono::DateTime::from_timestamp(d.as_secs() as i64, 0)
                .map(|dt| dt.date_naive())
                .unwrap_or_else(today_utc)
        });
    let git_date = if include_git {
        git_last_commit_date(workspace, &rel)
    } else {
        None
    };
    // Frescura del CONTENIDO: la fecha declarada por el doc es la claim
    // primaria (un commit masivo no actualiza el contenido). Fallback a
    // git/mtime solo cuando el doc no declara fecha (ahí missing_date
    // ya lo reporta por separado).
    let effective = declared_date.or(git_date).or(mtime_date);
    let age_days = effective.map(|d| days_between(d, today_utc()));
    let stale = age_days.map(|a| a > stale_days).unwrap_or(false);
    let missing_date = declared_date.is_none();
    let broken_refs = verify_doc_references(workspace, &head_clean);
    let unverified_claims = verify_doc_claims(workspace, &head_clean, sources);
    DocAudit {
        path: rel,
        declared_date,
        git_date,
        mtime_date,
        effective_date: effective,
        age_days,
        stale,
        repo_active_after: false, // se completa a nivel reporte
        missing_date,
        broken_refs,
        unverified_claims,
    }
}

// ─── Learnings dormidos ────────────────────────────────────────────────

struct LearningsAudit {
    file: String,
    total_records: usize,
    newest_record: Option<String>,
    oldest_record: Option<String>,
    dormant_high_conf: usize,
    dormant_samples: Vec<Value>,
    parse_errors: usize,
}

/// Extrae la fecha de un record JSONL probando campos comunes.
fn record_timestamp(v: &Value) -> Option<chrono::DateTime<chrono::Utc>> {
    let candidates = [
        v.pointer("/metadata/recorded_at"),
        v.get("recorded_at"),
        v.get("timestamp"),
        v.get("created_at"),
        v.get("ts"),
    ];
    for c in candidates.into_iter().flatten() {
        if let Some(s) = c.as_str() {
            if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(s) {
                return Some(dt.with_timezone(&chrono::Utc));
            }
            // formatos simples "2026-11-10 19:34:25"
            if let Ok(nd) = chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S") {
                return Some(nd.and_utc());
            }
            if let Ok(nd) = chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%dT%H:%M:%S") {
                return Some(nd.and_utc());
            }
        }
    }
    None
}

fn record_confidence(v: &Value) -> f64 {
    v.get("confidence")
        .and_then(|c| c.as_f64())
        .unwrap_or(0.0)
}

fn record_label(v: &Value) -> String {
    for key in ["dedup_key", "query", "prompt", "domain"] {
        if let Some(s) = v.get(key).and_then(|x| x.as_str()) {
            let t: String = s.chars().take(80).collect();
            return format!("{}:{}", key, t);
        }
    }
    "record".to_string()
}

fn audit_learnings_file(
    workspace: &Path,
    path: &Path,
    dormant_days: i64,
) -> LearningsAudit {
    let rel = path
        .strip_prefix(workspace)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/");
    let cutoff = chrono::Utc::now() - chrono::Duration::days(dormant_days);
    let mut audit = LearningsAudit {
        file: rel,
        total_records: 0,
        newest_record: None,
        oldest_record: None,
        dormant_high_conf: 0,
        dormant_samples: Vec::new(),
        parse_errors: 0,
    };
    let Ok(raw) = std::fs::read_to_string(path) else {
        return audit;
    };
    let mut newest: Option<chrono::DateTime<chrono::Utc>> = None;
    let mut oldest: Option<chrono::DateTime<chrono::Utc>> = None;
    for line in raw.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let v: Value = match serde_json::from_str(line) {
            Ok(v) => v,
            Err(_) => {
                audit.parse_errors += 1;
                continue;
            }
        };
        audit.total_records += 1;
        if let Some(ts) = record_timestamp(&v) {
            if newest.is_none_or(|n| ts > n) {
                newest = Some(ts);
            }
            if oldest.is_none_or(|o| ts < o) {
                oldest = Some(ts);
            }
            if ts < cutoff && record_confidence(&v) >= 0.7 {
                audit.dormant_high_conf += 1;
                if audit.dormant_samples.len() < 5 {
                    audit.dormant_samples.push(json!({
                        "label": record_label(&v),
                        "confidence": record_confidence(&v),
                        "last_seen": ts.to_rfc3339(),
                        "domain": v.get("domain").and_then(|d| d.as_str()),
                    }));
                }
            }
        }
    }
    audit.newest_record = newest.map(|d| d.to_rfc3339());
    audit.oldest_record = oldest.map(|d| d.to_rfc3339());
    audit
}

fn audit_learnings(workspace: &Path, dormant_days: i64) -> Vec<LearningsAudit> {
    let dir = workspace.join(LEARNINGS_DIR_REL);
    let mut audits = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&dir) {
        let mut files: Vec<PathBuf> = entries
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .filter(|p| p.extension().map(|x| x == "jsonl").unwrap_or(false))
            .collect();
        files.sort();
        for f in files {
            audits.push(audit_learnings_file(workspace, &f, dormant_days));
        }
    }
    audits
}

// ─── Suggested actions ─────────────────────────────────────────────────

fn suggested_actions(
    docs: &[DocAudit],
    learnings: &[LearningsAudit],
    repo_commits_30d: Option<i64>,
) -> Vec<Value> {
    let mut actions = Vec::new();
    for d in docs {
        if d.stale && !d.missing_date {
            actions.push(json!({
                "action": "doc_addendum",
                "doc": d.path,
                "severity": "warn",
                "age_days": d.age_days,
                "hint": "Doc con fecha declarada vieja y repo activo — agregar ADDENDUM fechado, no reescribir",
            }));
        }
        if d.missing_date {
            actions.push(json!({
                "action": "doc_date_missing",
                "doc": d.path,
                "severity": "info",
                "hint": "Sin fecha YYYY-MM-DD detectable — agregar 'última revisión' para tracking",
            }));
        }
        for b in &d.broken_refs {
            actions.push(json!({
                "action": "doc_broken_ref",
                "doc": d.path,
                "severity": "warn",
                "ref": b,
                "hint": "Referencia en doc que no matchea disco (dir/puerto inexistente o no declarado)",
            }));
        }
        if !d.unverified_claims.is_empty() {
            actions.push(json!({
                "action": "doc_unverified_claims",
                "doc": d.path,
                "severity": "warn",
                "claims": d.unverified_claims.len(),
                "sample": d.unverified_claims.iter().take(5).cloned().collect::<Vec<_>>(),
                "hint": "Claims de contenido que no verifican contra disco (paths, npm scripts, rutas frontend, env vars)",
            }));
        }
    }
    for l in learnings {
        if l.dormant_high_conf > 0 {
            actions.push(json!({
                "action": "resurface_learning",
                "file": l.file,
                "severity": "info",
                "dormant_high_conf": l.dormant_high_conf,
                "hint": "Learnings de confianza >=0.7 sin actividad reciente — candidatos a watchlist del battery regulator",
            }));
        }
        if l.total_records > 0 && l.parse_errors > l.total_records / 10 {
            actions.push(json!({
                "action": "learnings_parse_check",
                "file": l.file,
                "severity": "warn",
                "parse_errors": l.parse_errors,
                "hint": "Muchos records no parsean — posible corrupción o cambio de schema",
            }));
        }
    }
    if let Some(c) = repo_commits_30d {
        if c > 20 {
            actions.push(json!({
                "action": "repo_very_active",
                "severity": "info",
                "commits_30d": c,
                "hint": "Repo muy activo — los docs sin addendum reciente probablemente están stale",
            }));
        }
    }
    actions
}

// ─── Reporte + battery ─────────────────────────────────────────────────

fn write_report(report: &Value, workspace: &Path) -> Option<String> {
    let dir = workspace.join(REPORTS_DIR);
    if std::fs::create_dir_all(&dir).is_err() {
        return None;
    }
    let ts = chrono::Utc::now().format("%Y-%m-%dT%H-%M-%SZ");
    let path = dir.join(format!("doc-freshness-{}.json", ts));
    match serde_json::to_string_pretty(report) {
        Ok(body) => {
            std::fs::write(&path, body).ok()?;
            Some(path.display().to_string())
        }
        Err(_) => None,
    }
}

async fn record_battery_freshness(report_summary: Value) {
    let url = std::env::var("BYEBUT_BATTERY_URL")
        .or_else(|_| std::env::var("RUST_PREDICTION_SIDECAR_URL"))
        .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string());
    let base = url.trim_end_matches('/').to_string();
    let url = format!("{}/api/v1/battery/record", base);
    crate::power::ensure_url(&base).await;
    let payload = json!({
        "query": "doc freshness audit: docs canonicos vs actividad del repo + learnings dormidos",
        "output": report_summary,
        "domain": "docs:freshness",
        "confidence": 0.75,
        "source": "verified:doc_freshness",
        "dedup_key": format!("docfreshness-{}", chrono::Utc::now().format("%Y%m%d%H")),
        "metadata": { "type": "doc_freshness_audit", "verification": "objective" },
    });
    let client = match reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
    {
        Ok(c) => c,
        Err(_) => return,
    };
    let _ = client.post(&url).json(&payload).send().await;
}

// ─── Apply addendums (cierre del loop, opt-in) ─────────────────────────
//
// Cuando `apply_addendums` está activo, por cada doc stale se AGREGA al
// final un bloque de auditoría fechado y marcado como generado. Nunca
// reescribe contenido histórico (convención del repo: addendums fechados).
// Dedup: si el doc ya contiene el marcador del día, no se toca.

// ─── Snapshot/rollback (append_freshness_addendum) ─────────────────────
//
// Antes de tocar un doc se copia a `.agents/data/doc_snapshots/` (cap 5
// por doc). Después del append se verifica el bloque persistido con el
// gate compartido; si falla, se restaura el contenido original.

fn doc_snapshot_dir(workspace: &Path) -> PathBuf {
    workspace.join(".agents/data/doc_snapshots")
}

fn snapshot_doc(workspace: &Path, rel: &str) -> Option<PathBuf> {
    let data = std::fs::read(workspace.join(rel)).ok()?;
    let dir = doc_snapshot_dir(workspace);
    std::fs::create_dir_all(&dir).ok()?;
    let safe = rel.replace(['/', '\\', ':'], "_");
    let ts = chrono::Utc::now().format("%Y%m%dT%H%M%S").to_string();
    let dst = dir.join(format!("{}@{}.bak", safe, ts));
    std::fs::write(&dst, &data).ok()?;
    // Cap 5 snapshots por doc (los más viejos se podan).
    let mut snaps: Vec<(PathBuf, std::time::SystemTime)> = std::fs::read_dir(&dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with(&safe))
        .filter_map(|e| {
            e.metadata()
                .and_then(|m| m.modified())
                .ok()
                .map(|t| (e.path(), t))
        })
        .collect();
    snaps.sort_by_key(|(_, t)| *t);
    for (p, _) in snaps.iter().rev().skip(5) {
        let _ = std::fs::remove_file(p);
    }
    Some(dst)
}

fn append_freshness_addendum(
    workspace: &Path,
    d: &DocAudit,
    report_path: Option<&str>,
    repo_commits: Option<i64>,
) -> Option<Value> {
    let today = today_utc();
    let path = workspace.join(&d.path);
    let existing = std::fs::read_to_string(&path).ok()?;
    let marker = format!("Auditoría de frescura — {}", today);
    if existing.contains(&marker) {
        return None; // ya auditado hoy
    }
    let snapshot = snapshot_doc(workspace, &d.path);
    let block = format!(
        "\n\n---\n\n## {} (DocFreshnessAgent)\n\n\
         > Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.\n\
         >\n\
         > - Última fecha declarada en el doc: {}\n\
         > - Último commit del archivo: {}\n\
         > - Commits del repo en la ventana de auditoría: {}\n\
         > - Reporte completo: `{}`\n\
         >\n\
         > Este documento probablemente está desactualizado respecto al código. \
         Revisar y agregar addendum manual con el estado real.\n",
        marker,
        d.declared_date
            .map(|x| x.to_string())
            .unwrap_or_else(|| "sin fecha".to_string()),
        d.git_date
            .map(|x| x.to_string())
            .unwrap_or_else(|| "desconocido".to_string()),
        repo_commits
            .map(|c| c.to_string())
            .unwrap_or_else(|| "n/d".to_string()),
        report_path.unwrap_or("reports/doc-freshness-*.json"),
    );
    use std::io::Write;
    let write_result = std::fs::OpenOptions::new()
        .append(true)
        .open(&path)
        .and_then(|mut f| f.write_all(block.as_bytes()));
    if write_result.is_err() {
        // Escritura fallida → restaurar el contenido original.
        let rollback_error = std::fs::write(&path, &existing)
            .err()
            .map(|error| error.to_string());
        return Some(json!({
            "doc": d.path,
            "addendum_date": today.to_string(),
            "rolled_back": rollback_error.is_none(),
            "reason": "write_failed",
            "rollback_error": rollback_error,
            "snapshot": snapshot.map(|p| p.to_string_lossy().to_string()),
        }));
    }
    let verification = std::fs::read_to_string(&path)
        .map_err(|error| error.to_string())
        .and_then(|written| {
            let suffix = written
                .strip_prefix(&existing)
                .ok_or_else(|| "el contenido previo cambió durante el append".to_string())?;
            if suffix != block {
                return Err("el contenido agregado no coincide con el bloque generado".to_string());
            }
            DocumentWriterAgent::post_write_gate(&path, suffix)
        });
    if let Err(reason) = verification {
        let rollback_error = std::fs::write(&path, &existing)
            .err()
            .map(|error| error.to_string());
        return Some(json!({
            "doc": d.path,
            "addendum_date": today.to_string(),
            "rolled_back": rollback_error.is_none(),
            "reason": "post_write_verification_failed",
            "verification_error": reason,
            "rollback_error": rollback_error,
            "snapshot": snapshot.map(|p| p.to_string_lossy().to_string()),
        }));
    }
    Some(json!({
        "doc": d.path,
        "addendum_date": today.to_string(),
        "age_days": d.age_days,
        "verified": true,
        "snapshot": snapshot.map(|p| p.to_string_lossy().to_string()),
    }))
}

// ─── Circuit breaker (apply_addendums) ─────────────────────────────────
//
// Estado persistido en `.agents/doc_freshness_apply_state.json`:
// - Por doc: `consecutive_days` — si un doc stale recibe addendum varios
//   días seguidos sin resolverse, el marcador dejó de aportar (el doc
//   sigue stale porque nadie lo actualizó) → se frena ese doc.
// - Global: `total_applied` — tope total de addendums antes de frenar
//   todo el mecanismo hasta intervención manual.

const BREAKER_MAX_CONSECUTIVE_DAYS: u64 = 3;
const BREAKER_MAX_TOTAL_APPLIED: u64 = 90;

fn apply_state_path(workspace: &Path) -> PathBuf {
    workspace
        .join(".agents")
        .join("doc_freshness_apply_state.json")
}

fn load_apply_state(workspace: &Path) -> serde_json::Map<String, Value> {
    std::fs::read_to_string(apply_state_path(workspace))
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v.as_object().cloned())
        .unwrap_or_default()
}

fn save_apply_state(workspace: &Path, state: &serde_json::Map<String, Value>) {
    let path = apply_state_path(workspace);
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(body) = serde_json::to_string_pretty(&Value::Object(state.clone())) {
        let _ = std::fs::write(&path, body);
    }
}

// ─── Agente ────────────────────────────────────────────────────────────

pub struct DocFreshnessAgent;

impl std::fmt::Debug for DocFreshnessAgent {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("DocFreshnessAgent").finish()
    }
}

impl Clone for DocFreshnessAgent {
    fn clone(&self) -> Self {
        Self
    }
}

impl Default for DocFreshnessAgent {
    fn default() -> Self {
        Self
    }
}

#[async_trait]
impl Subagent for DocFreshnessAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("full")
            .to_string();
        let want_docs = matches!(mode.as_str(), "docs" | "full" | "audit");
        let want_learnings = matches!(mode.as_str(), "learnings" | "full");
        let stale_days = param_i64(task, "stale_days", DEFAULT_STALE_DAYS);
        let dormant_days = param_i64(task, "dormant_days", DEFAULT_DORMANT_DAYS);
        let max_docs = param_usize(task, "max_docs", env_usize("DOC_FRESHNESS_MAX_DOCS", DEFAULT_MAX_DOCS));
        let include_git = task
            .parameters
            .get("include_git")
            .and_then(|v| v.as_bool())
            .unwrap_or(!env_flag_off("DOC_FRESHNESS_NO_GIT"));

        let workspace = task_root(task);
        let today = today_utc();

        // Actividad del repo en ventana stale_days (una sola llamada git).
        let repo_commits_window = if include_git {
            git_commits_since(&workspace, stale_days)
        } else {
            None
        };

        let mut doc_audits: Vec<DocAudit> = Vec::new();
        if want_docs {
            // Scope explícito: parameters.files (array de paths relativos)
            // audita SOLO esos docs — permite pipelines que actualizan un
            // doc concreto sin correr el audit completo del workspace
            // (gap detectado 2026-11-20: el agente ignoraba files target).
            let scoped: Vec<PathBuf> = task
                .parameters
                .get("files")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str())
                        .map(|rel| workspace.join(rel))
                        .filter(|p| p.is_file())
                        .collect()
                })
                .unwrap_or_default();
            let candidates = if scoped.is_empty() {
                collect_doc_candidates(&workspace, max_docs)
            } else {
                scoped
            };
            let claim_sources = build_claim_sources(&workspace);
            for path in candidates {
                doc_audits.push(audit_doc(
                    &workspace,
                    &path,
                    include_git,
                    stale_days,
                    &claim_sources,
                ));
            }
            // repo_active_after: doc effective_date < (today - stale_days)
            // Y el repo tuvo commits en esa ventana.
            if let Some(commits) = repo_commits_window {
                for d in &mut doc_audits {
                    if let Some(ed) = d.effective_date {
                        d.repo_active_after =
                            days_between(ed, today) > stale_days && commits > 0;
                    }
                }
            }
        }

        let mut learnings_audits: Vec<LearningsAudit> = Vec::new();
        if want_learnings {
            learnings_audits = audit_learnings(&workspace, dormant_days);
        }

        // Convertir a JSON serializable.
        let docs_json: Vec<Value> = doc_audits
            .iter()
            .map(|d| {
                json!({
                    "doc": d.path,
                    "declared_date": d.declared_date,
                    "git_date": d.git_date,
                    "mtime_date": d.mtime_date,
                    "effective_date": d.effective_date,
                    "age_days": d.age_days,
                    "stale": d.stale,
                    "repo_active_after": d.repo_active_after,
                    "missing_date": d.missing_date,
                    "broken_refs": d.broken_refs,
                    "unverified_claims": d.unverified_claims,
                })
            })
            .collect();
        let learnings_json: Vec<Value> = learnings_audits
            .iter()
            .map(|l| {
                json!({
                    "file": l.file,
                    "total_records": l.total_records,
                    "newest_record": l.newest_record,
                    "oldest_record": l.oldest_record,
                    "dormant_high_conf": l.dormant_high_conf,
                    "dormant_samples": l.dormant_samples,
                    "parse_errors": l.parse_errors,
                })
            })
            .collect();

        let stale_docs = docs_json.iter().filter(|d| d["stale"] == true).count();
        let missing_dates = docs_json.iter().filter(|d| d["missing_date"] == true).count();
        let dormant_total: usize = learnings_audits.iter().map(|l| l.dormant_high_conf).sum();

        let actions = suggested_actions(&doc_audits, &learnings_audits, repo_commits_window);

        let totals = json!({
            "docs_audited": doc_audits.len(),
            "docs_stale": stale_docs,
            "docs_missing_date": missing_dates,
            "docs_broken_refs": docs_json.iter().map(|d| d["broken_refs"].as_array().map(|a| a.len()).unwrap_or(0)).sum::<usize>(),
            "docs_unverified_claims": docs_json.iter().map(|d| d["unverified_claims"].as_array().map(|a| a.len()).unwrap_or(0)).sum::<usize>(),
            "learnings_files": learnings_audits.len(),
            "learnings_records": learnings_audits.iter().map(|l| l.total_records).sum::<usize>(),
            "learnings_dormant_high_conf": dormant_total,
            "repo_commits_window": repo_commits_window,
            "stale_days": stale_days,
            "dormant_days": dormant_days,
            "suggested_actions": actions.len(),
        });

        let report = json!({
            "agent": "DocFreshnessAgent",
            "mode": mode,
            "generated_at": chrono::Utc::now().to_rfc3339(),
            "workspace": workspace.display().to_string(),
            "totals": totals,
            "docs": docs_json,
            "learnings": learnings_json,
            "suggested_actions": actions,
            "note": "Determinista — evidencia git/fs/disco, sin LLM. Los docs se corrigen con ADDENDUMS fechados, nunca reescritura.",
        });

        let should_write_report = task
            .parameters
            .get("write_report")
            .and_then(|v| v.as_bool())
            .unwrap_or(matches!(mode.as_str(), "full"));
        let report_path = if should_write_report {
            write_report(&report, &workspace)
        } else {
            None
        };

        // Cierre del loop (opt-in): apply_addendums agrega un bloque de
        // auditoría fechado al final de cada doc stale. Solo docs con
        // fecha declarada (los missing_date no tienen contexto para
        // auditar). Cap: DOC_FRESHNESS_MAX_APPLY (default 3).
        let apply_addendums = task
            .parameters
            .get("apply_addendums")
            .and_then(|v| v.as_bool())
            .unwrap_or_else(|| env_flag_on("DOC_FRESHNESS_APPLY"));
        let mut addendums_applied: Vec<Value> = Vec::new();
        let mut breaker_skipped: Vec<Value> = Vec::new();
        let mut addendum_failures: Vec<Value> = Vec::new();
        if apply_addendums {
            let max_apply = env_usize("DOC_FRESHNESS_MAX_APPLY", 3);
            let mut state = load_apply_state(&workspace);
            let total_applied = state
                .get("_total_applied")
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            let today = today_utc();
            let yesterday = (today - chrono::Duration::days(1)).to_string();
            let global_tripped = total_applied >= BREAKER_MAX_TOTAL_APPLIED;
            if global_tripped {
                tracing::warn!(
                    "[DocFreshness] circuit breaker global: {} addendums acumulados >= {} — aplicar requiere reset manual de .agents/doc_freshness_apply_state.json",
                    total_applied, BREAKER_MAX_TOTAL_APPLIED
                );
            }
            for d in doc_audits
                .iter()
                .filter(|d| d.stale && !d.missing_date)
                .take(max_apply)
            {
                if global_tripped {
                    breaker_skipped.push(json!({"doc": d.path, "reason": "global_breaker"}));
                    continue;
                }
                let consec = state
                    .get(&d.path)
                    .and_then(|e| e.get("consecutive_days"))
                    .and_then(|v| v.as_u64())
                    .unwrap_or(0);
                if consec >= BREAKER_MAX_CONSECUTIVE_DAYS {
                    breaker_skipped.push(json!({
                        "doc": d.path,
                        "reason": "doc_breaker",
                        "consecutive_days": consec,
                    }));
                    continue;
                }
                if let Some(mut entry) = append_freshness_addendum(
                    &workspace,
                    d,
                    report_path.as_deref(),
                    repo_commits_window,
                ) {
                    if entry["verified"] != true {
                        addendum_failures.push(entry);
                        continue;
                    }
                    let last = state
                        .get(&d.path)
                        .and_then(|e| e.get("last_applied"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let new_consec = if last == yesterday { consec + 1 } else { 1 };
                    state.insert(
                        d.path.clone(),
                        json!({
                            "last_applied": today.to_string(),
                            "consecutive_days": new_consec,
                        }),
                    );
                    entry["consecutive_days"] = json!(new_consec);
                    addendums_applied.push(entry);
                }
            }
            if !addendums_applied.is_empty() {
                state.insert(
                    "_total_applied".to_string(),
                    json!(total_applied + addendums_applied.len() as u64),
                );
                save_apply_state(&workspace, &state);
            }
            if !addendums_applied.is_empty()
                || !breaker_skipped.is_empty()
                || !addendum_failures.is_empty()
            {
                tracing::info!(
                    "[DocFreshness] {} addendums aplicados, {} frenados por circuit breaker, {} fallidos",
                    addendums_applied.len(),
                    breaker_skipped.len(),
                    addendum_failures.len()
                );
            }
        }

        let battery_summary = json!({
            "mode": mode,
            "totals": report["totals"],
            "top_stale_docs": docs_json.iter().filter(|d| d["stale"] == true).take(5).cloned().collect::<Vec<_>>(),
            "top_dormant_learnings": learnings_json.iter().filter(|l| l["dormant_high_conf"].as_u64().unwrap_or(0) > 0).take(5).cloned().collect::<Vec<_>>(),
        });
        tokio::spawn(record_battery_freshness(battery_summary));

        let mut result = report;
        if let Some(path) = &report_path {
            result["report_path"] = json!(path);
        }
        if apply_addendums {
            result["addendums_applied"] = json!(addendums_applied);
            if !breaker_skipped.is_empty() {
                result["circuit_breaker_skipped"] = json!(breaker_skipped);
            }
            if !addendum_failures.is_empty() {
                result["addendum_failures"] = json!(addendum_failures);
            }
        }
        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "DocFreshnessAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "doc_freshness".to_string(),
            "docs_audit".to_string(),
            "stale_docs".to_string(),
            "doc_drift".to_string(),
            "learnings_dormant".to_string(),
            "knowledge_resurface".to_string(),
            "repo_activity_vs_docs".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        50
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(self.clone())
    }
}

// ─── Tests ─────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn latest_date_picks_max() {
        let text = "roadmap 2026-10-01 y update 2026-11-16 más viejo 2025-01-01";
        let d = latest_date_in_text(text).unwrap();
        assert_eq!(d.to_string(), "2026-11-16");
    }

    #[test]
    fn latest_date_none_on_garbage() {
        assert!(latest_date_in_text("sin fechas aca").is_none());
        assert!(latest_date_in_text("2026-13-99 inválida").is_none());
    }

    #[test]
    fn record_timestamp_common_fields() {
        let v = json!({"metadata": {"recorded_at": "2026-11-10T19:34:25+00:00"}, "confidence": 0.5});
        assert!(record_timestamp(&v).is_some());
        let v2 = json!({"timestamp": "2026-11-10 19:34:25", "confidence": 0.5});
        assert!(record_timestamp(&v2).is_some());
        let v3 = json!({"confidence": 0.5});
        assert!(record_timestamp(&v3).is_none());
    }

    #[test]
    fn learnings_dormant_detection() {
        let dir = std::env::temp_dir().join(format!("docfresh-test-{}", uuid::Uuid::new_v4()));
        let learn_dir = dir.join(LEARNINGS_DIR_REL);
        std::fs::create_dir_all(&learn_dir).unwrap();
        let old = (chrono::Utc::now() - chrono::Duration::days(60)).to_rfc3339();
        let new = chrono::Utc::now().to_rfc3339();
        let file = learn_dir.join("test.jsonl");
        std::fs::write(
            &file,
            format!(
                "{{\"confidence\":0.9,\"domain\":\"x\",\"dedup_key\":\"old1\",\"metadata\":{{\"recorded_at\":\"{}\"}}}}\n{{\"confidence\":0.9,\"domain\":\"x\",\"dedup_key\":\"new1\",\"metadata\":{{\"recorded_at\":\"{}\"}}}}\nnot-json\n",
                old, new
            ),
        )
        .unwrap();
        let audit = audit_learnings_file(&dir, &file, 30);
        assert_eq!(audit.total_records, 2);
        assert_eq!(audit.parse_errors, 1);
        assert_eq!(audit.dormant_high_conf, 1);
        assert_eq!(audit.dormant_samples.len(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn addendum_appends_once_per_day_and_never_rewrites() {
        let dir = std::env::temp_dir().join(format!("docfresh-add-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let doc = dir.join("DOC.md");
        std::fs::write(&doc, "# Doc \n\nContenido original.\n").unwrap();
        let audit = DocAudit {
            path: "DOC.md".to_string(),
            declared_date: Some(chrono::NaiveDate::from_ymd_opt(2026, 1, 1).unwrap()),
            git_date: None,
            mtime_date: None,
            effective_date: None,
            age_days: Some(300),
            stale: true,
            repo_active_after: true,
            missing_date: false,
            broken_refs: vec![],
            unverified_claims: vec![],
        };
        let first = append_freshness_addendum(&dir, &audit, Some("reports/x.json"), Some(42));
        assert!(first.is_some());
        assert_eq!(first.as_ref().unwrap()["verified"], true);
        let after_first = std::fs::read_to_string(&doc).unwrap();
        assert!(after_first.starts_with("# Doc \n"));
        assert!(after_first.contains("Contenido original."));
        assert!(after_first.contains("Auditoría de frescura"));
        // Dedup: segunda llamada el mismo día no agrega nada.
        let second = append_freshness_addendum(&dir, &audit, Some("reports/x.json"), Some(42));
        assert!(second.is_none());
        let after_second = std::fs::read_to_string(&doc).unwrap();
        assert_eq!(after_first, after_second);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn apply_state_roundtrip() {
        let dir = std::env::temp_dir().join(format!("docfresh-state-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        assert!(load_apply_state(&dir).is_empty());
        let mut state = serde_json::Map::new();
        state.insert("docs/X.md".to_string(), json!({"consecutive_days": 2}));
        save_apply_state(&dir, &state);
        let loaded = load_apply_state(&dir);
        assert_eq!(
            loaded["docs/X.md"]["consecutive_days"].as_u64().unwrap(),
            2
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// E2E del ciclo apply_addendums + circuit breakers sobre un workspace
    /// fixture. Un solo test fn: BYEBUT_WORKSPACE_ROOT es process-global.
    #[tokio::test]
    async fn apply_addendums_lifecycle_and_breakers() {
        use std::collections::HashMap;

        fn set_mtime_days_ago(path: &Path, days: i64) {
            let t = std::time::SystemTime::now()
                - std::time::Duration::from_secs(days as u64 * 86_400);
            if let Ok(f) = std::fs::File::options().write(true).open(path) {
                let _ = f.set_modified(t);
            }
        }
        fn make_task(apply: bool) -> Task {
            Task {
                task_id: uuid::Uuid::new_v4().to_string(),
                task_type: "doc_freshness".to_string(),
                parameters: [
                    ("mode".to_string(), json!("docs")),
                    ("include_git".to_string(), json!(false)),
                    ("write_report".to_string(), json!(true)),
                    ("apply_addendums".to_string(), json!(apply)),
                ]
                .into_iter()
                .collect::<HashMap<_, _>>(),
                context: None,
                required_capability: None,
                agent_name: None,
            }
        }
        fn marker_count(path: &Path) -> usize {
            std::fs::read_to_string(path)
                .unwrap_or_default()
                .matches("Auditoría de frescura")
                .count()
        }

        let root = std::env::temp_dir().join(format!("docfresh-e2e-{}", uuid::Uuid::new_v4()));
        let docs = root.join("docs");
        std::fs::create_dir_all(&docs).unwrap();
        let agents_md = root.join("AGENTS.md");
        std::fs::write(&agents_md, "# AGENTS\n\nÚltima revisión factual: 2026-08-01.\n").unwrap();
        let old_doc = docs.join("OLD.md");
        std::fs::write(&old_doc, "# Viejo\n\nÚltima actualización: 2026-08-15.\n").unwrap();
        let fresh_doc = docs.join("FRESH.md");
        std::fs::write(
            &fresh_doc,
            &format!(
                "# Fresco\n\nÚltima actualización: {}.\n",
                chrono::Utc::now().format("%Y-%m-%d")
            ),
        )
        .unwrap();
        for p in [&agents_md, &old_doc] {
            set_mtime_days_ago(p, 60);
        }
        std::env::set_var("BYEBUT_WORKSPACE_ROOT", &root);
        std::env::set_var("BYEBUT_BATTERY_URL", "http://127.0.0.1:9");

        let agent = DocFreshnessAgent;

        // Fase 1: apply → 2 addendums, FRESH intacto, append-only.
        let res = agent.execute(&make_task(true)).await;
        assert!(res.success, "execute falló: {:?}", res.error);
        let applied = res.result["addendums_applied"].as_array().unwrap();
        assert_eq!(applied.len(), 2, "esperaba 2 addendums (AGENTS.md + OLD.md)");
        assert_eq!(marker_count(&agents_md), 1);
        assert_eq!(marker_count(&old_doc), 1);
        assert_eq!(marker_count(&fresh_doc), 0, "doc fresco no debe tocarse");
        assert!(std::fs::read_to_string(&agents_md)
            .unwrap()
            .contains("Última revisión factual: 2026-08-01"));

        let state_path = root.join(".agents").join("doc_freshness_apply_state.json");
        assert!(state_path.exists());
        let state: Value =
            serde_json::from_str(&std::fs::read_to_string(&state_path).unwrap()).unwrap();
        assert_eq!(state["AGENTS.md"]["consecutive_days"], json!(1));
        assert_eq!(state["docs/OLD.md"]["consecutive_days"], json!(1));

        // Fase 2: dedup mismo día → no re-escribe.
        let res2 = agent.execute(&make_task(true)).await;
        assert!(res2.success);
        assert!(res2.result["addendums_applied"]
            .as_array()
            .unwrap()
            .is_empty());
        assert_eq!(marker_count(&agents_md), 1);
        assert_eq!(marker_count(&old_doc), 1);

        // Fase 3: circuit breaker por doc (consecutive_days=3).
        let mut state_v = state.as_object().unwrap().clone();
        for key in ["AGENTS.md", "docs/OLD.md"] {
            state_v.insert(
                key.to_string(),
                json!({"last_applied": "2026-11-16", "consecutive_days": 3}),
            );
        }
        std::fs::write(&state_path, serde_json::to_string_pretty(&Value::Object(state_v.clone())).unwrap())
            .unwrap();
        let res3 = agent.execute(&make_task(true)).await;
        assert!(res3.success);
        let skipped = res3.result["circuit_breaker_skipped"]
            .as_array()
            .cloned()
            .unwrap_or_default();
        assert!(
            skipped.iter().any(|s| s["reason"] == "doc_breaker"),
            "esperaba doc_breaker en {:?}",
            res3.result
        );

        // Fase 4: circuit breaker global (_total_applied >= 90).
        state_v.insert("_total_applied".to_string(), json!(90));
        std::fs::write(&state_path, serde_json::to_string_pretty(&Value::Object(state_v)).unwrap())
            .unwrap();
        let res4 = agent.execute(&make_task(true)).await;
        assert!(res4.success);
        let skipped4 = res4.result["circuit_breaker_skipped"]
            .as_array()
            .cloned()
            .unwrap_or_default();
        assert!(
            skipped4.iter().any(|s| s["reason"] == "global_breaker"),
            "esperaba global_breaker en {:?}",
            res4.result
        );

        // Fase 5: apply_addendums=false → no escribe nada.
        std::fs::remove_file(&state_path).unwrap();
        let before = marker_count(&agents_md);
        let res5 = agent.execute(&make_task(false)).await;
        assert!(res5.success);
        assert!(res5.result.get("addendums_applied").is_none());
        assert_eq!(marker_count(&agents_md), before);

        let _ = std::fs::remove_dir_all(&root);
    }

    /// Smoke contra el repo real (workspace default = raíz del proyecto).
    /// Escribe reports/doc-freshness-*.json y postea a battery — ignorado
    /// por defecto. Correr: `cargo test --lib live_repo_audit -- --ignored --nocapture`
    #[tokio::test]
    #[ignore]
    async fn live_repo_audit_smoke() {
        use std::collections::HashMap;
        std::env::remove_var("BYEBUT_WORKSPACE_ROOT");
        let task = Task {
            task_id: uuid::Uuid::new_v4().to_string(),
            task_type: "doc_freshness".to_string(),
            parameters: [
                ("mode".to_string(), json!("full")),
                ("write_report".to_string(), json!(true)),
                ("apply_addendums".to_string(), json!(false)),
            ]
            .into_iter()
            .collect::<HashMap<_, _>>(),
            context: None,
            required_capability: None,
            agent_name: None,
        };
        let res = DocFreshnessAgent.execute(&task).await;
        assert!(res.success, "audit falló: {:?}", res.error);
        eprintln!(
            "LIVE AUDIT totals: {}",
            serde_json::to_string_pretty(&res.result["totals"]).unwrap()
        );
        eprintln!("report: {}", res.result["report_path"]);
    }
}
