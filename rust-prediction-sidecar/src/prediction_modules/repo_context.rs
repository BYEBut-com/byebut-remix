//! Repo Context — snapshot real del repositorio para que los engines
//! dejen de responder con plantillas hardcodeadas y razonen sobre datos
//! medidos del disco.
//!
//! Recolecta (una vez cada `SNAPSHOT_TTL`):
//! - Inventario del workspace Cargo (miembros)
//! - Conteos de archivos y líneas por lenguaje (.rs, .ts/.tsx, .sql, .md)
//! - Tests, TODOs, unwrap()/expect() en Rust
//! - Módulos declarados en `rust-sidecar/src/modules/mod.rs` y cuáles
//!   están "wireados" (su nombre aparece en main.rs / lib.rs / api/)
//! - Superficies: rutas Express, páginas Next.js, migraciones SQL
//!
//! La detección de huérfanos es una heurística honesta por nombre de
//! símbolo: un módulo "wireado" puede igual estar sub-utilizado; un
//! "huérfano" puede ser usado por otro módulo. Sirve como inventario,
//! no como prueba de código muerto.

use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use walkdir::WalkDir;

const SNAPSHOT_TTL: Duration = Duration::from_secs(600);
const MAX_FILE_BYTES: u64 = 2 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
pub struct RepoSnapshot {
    pub root: String,
    pub collected_at: String,
    pub collection_ms: u128,
    pub workspace_members: Vec<String>,
    pub rust_files: usize,
    pub rust_loc: usize,
    pub ts_files: usize,
    pub ts_loc: usize,
    pub test_files: usize,
    pub test_functions: usize,
    pub todo_markers: usize,
    pub unwrap_calls: usize,
    pub api_route_files: usize,
    pub next_pages: usize,
    pub sql_migrations: usize,
    pub markdown_docs: usize,
    pub rust_sidecar_modules_declared: Vec<String>,
    pub rust_sidecar_modules_wired: Vec<String>,
    pub rust_sidecar_modules_orphan_candidates: Vec<String>,
}

fn repo_root() -> PathBuf {
    if let Ok(custom) = std::env::var("BYEBUT_REPO_ROOT") {
        let p = PathBuf::from(custom);
        if p.exists() {
            return p;
        }
    }
    // rust-prediction-sidecar vive directamente bajo la raíz del repo.
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."))
}

fn skip_dir(name: &str) -> bool {
    matches!(
        name,
        "target"
            | "node_modules"
            | ".git"
            | ".next"
            | "dist"
            | "build"
            | "coverage"
            | ".vercel"
            | ".turbo"
            | "out"
            | "recovery"
            | "__pycache__"
            | ".pytest_cache"
    )
}

fn is_test_file(path: &Path, name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    n.contains("_test.")
        || n.contains(".test.")
        || n.contains(".spec.")
        || n.starts_with("test_")
        || path
            .components()
            .any(|c| c.as_os_str().to_string_lossy() == "tests")
}

fn count_test_functions(content: &str) -> usize {
    content.matches("#[test]").count()
        + content.matches("#[actix_web::test]").count()
        + content.matches("#[tokio::test]").count()
}

/// Parsea `pub mod <name>;` / `pub mod <name> {` de un mod.rs.
fn parse_mod_declarations(content: &str) -> Vec<String> {
    let mut out = Vec::new();
    for line in content.lines() {
        let t = line.trim();
        if let Some(rest) = t.strip_prefix("pub mod ") {
            let name: String = rest
                .trim_end_matches(';')
                .trim_end_matches('{')
                .trim()
                .chars()
                .take_while(|c| c.is_alphanumeric() || *c == '_')
                .collect();
            if !name.is_empty() {
                out.push(name);
            }
        }
    }
    out
}

fn read_capped(path: &Path) -> Option<String> {
    let meta = std::fs::metadata(path).ok()?;
    if meta.len() > MAX_FILE_BYTES {
        return None;
    }
    std::fs::read_to_string(path).ok()
}

pub fn collect() -> RepoSnapshot {
    let started = Instant::now();
    let root = repo_root();

    let mut snap = RepoSnapshot {
        root: root.display().to_string(),
        collected_at: chrono::Utc::now().to_rfc3339(),
        collection_ms: 0,
        workspace_members: Vec::new(),
        rust_files: 0,
        rust_loc: 0,
        ts_files: 0,
        ts_loc: 0,
        test_files: 0,
        test_functions: 0,
        todo_markers: 0,
        unwrap_calls: 0,
        api_route_files: 0,
        next_pages: 0,
        sql_migrations: 0,
        markdown_docs: 0,
        rust_sidecar_modules_declared: Vec::new(),
        rust_sidecar_modules_wired: Vec::new(),
        rust_sidecar_modules_orphan_candidates: Vec::new(),
    };

    // Workspace members desde el Cargo.toml raíz.
    // Formatos soportados: `members = [` multilínea y `members = ["a", "b"]` inline.
    if let Some(toml) = read_capped(&root.join("Cargo.toml")) {
        let mut in_members = false;
        for line in toml.lines() {
            let t = line.trim();
            if t.starts_with('[') && t.ends_with(']') && !t.contains('=') {
                in_members = false;
                continue;
            }
            if !in_members {
                if t.starts_with("members") && t.contains('[') {
                    // Parte inline: members = ["a", "b"] — si el array
                    // cierra en la misma línea no entramos en modo lista.
                    if let Some(bracket) = t.find('[') {
                        let inner = &t[bracket + 1..];
                        for part in inner.split(|c| c == '"' || c == ',' || c == ']') {
                            let m = part.trim().trim_end_matches('/');
                            if !m.is_empty() && !m.contains(' ') {
                                snap.workspace_members.push(m.to_string());
                            }
                        }
                        in_members = !inner.contains(']');
                    }
                }
                continue;
            }
            // Dentro del array multilínea: extraer strings entre comillas.
            let mut chars = t.chars();
            while let Some(c) = chars.next() {
                if c == '"' {
                    let mut name = String::new();
                    for c2 in chars.by_ref() {
                        if c2 == '"' {
                            break;
                        }
                        name.push(c2);
                    }
                    let name = name.trim_end_matches('/');
                    if !name.is_empty() {
                        snap.workspace_members.push(name.to_string());
                    }
                }
            }
            if t.contains(']') {
                in_members = false;
            }
        }
        snap.workspace_members.sort();
        snap.workspace_members.dedup();
    }

    // Inventario de módulos del monolito.
    let sidecar_mod_rs = root.join("rust-sidecar/src/modules/mod.rs");
    if let Some(content) = read_capped(&sidecar_mod_rs) {
        snap.rust_sidecar_modules_declared = parse_mod_declarations(&content);
    }

    // Corpus "wireado": main.rs + lib.rs + api/*.rs del monolito.
    let mut wired_corpus = String::new();
    for rel in [
        "rust-sidecar/src/main.rs",
        "rust-sidecar/src/lib.rs",
    ] {
        if let Some(c) = read_capped(&root.join(rel)) {
            wired_corpus.push_str(&c);
            wired_corpus.push('\n');
        }
    }
    let api_dir = root.join("rust-sidecar/src/api");
    if api_dir.is_dir() {
        if let Ok(entries) = std::fs::read_dir(&api_dir) {
            for e in entries.flatten() {
                let p = e.path();
                if p.extension().map(|x| x == "rs").unwrap_or(false) {
                    if let Some(c) = read_capped(&p) {
                        wired_corpus.push_str(&c);
                        wired_corpus.push('\n');
                    }
                }
            }
        }
    }

    for module in &snap.rust_sidecar_modules_declared {
        // Coincidencia por token completo para evitar falsos positivos
        // de substring (ej. "cache" dentro de "smart_cache").
        let is_wired = wired_corpus
            .split(|c: char| !(c.is_alphanumeric() || c == '_'))
            .any(|tok| tok == module.as_str());
        if is_wired {
            snap.rust_sidecar_modules_wired.push(module.clone());
        } else {
            snap.rust_sidecar_modules_orphan_candidates.push(module.clone());
        }
    }
    snap.rust_sidecar_modules_declared.sort();
    snap.rust_sidecar_modules_wired.sort();
    snap.rust_sidecar_modules_orphan_candidates.sort();

    // Walk general del repo.
    let mut seen_pages = HashSet::new();
    for entry in WalkDir::new(&root)
        .into_iter()
        .filter_entry(|e| {
            !(e.file_type().is_dir() && skip_dir(&e.file_name().to_string_lossy()))
        })
        .into_iter()
        .flatten()
    {
        let path = entry.path();
        if !entry.file_type().is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        let ext = path
            .extension()
            .map(|e| e.to_string_lossy().to_ascii_lowercase())
            .unwrap_or_default();

        match ext.as_str() {
            "rs" => {
                snap.rust_files += 1;
                if let Some(c) = read_capped(path) {
                    snap.rust_loc += c.lines().count();
                    snap.todo_markers += c.matches("TODO").count() + c.matches("FIXME").count();
                    snap.unwrap_calls += c.matches(".unwrap()").count() + c.matches(".expect(").count();
                    if is_test_file(path, &name) {
                        snap.test_files += 1;
                        snap.test_functions += count_test_functions(&c);
                    }
                }
            }
            "ts" | "tsx" | "js" | "jsx" => {
                let is_ts = ext == "ts" || ext == "tsx";
                if is_ts {
                    snap.ts_files += 1;
                }
                if let Some(c) = read_capped(path) {
                    if is_ts {
                        snap.ts_loc += c.lines().count();
                    }
                    snap.todo_markers += c.matches("TODO").count() + c.matches("FIXME").count();
                    if is_test_file(path, &name) || name.ends_with(".test.ts") || name.ends_with(".spec.ts") {
                        snap.test_files += 1;
                    }
                    // Rutas Express: archivos bajo server/routes.
                    if path.to_string_lossy().replace('\\', "/").contains("/server/routes/") {
                        snap.api_route_files += 1;
                    }
                    // Páginas Next.js: page.tsx/page.tsx bajo src/app (dedup por dir).
                    if (name == "page.tsx" || name == "page.ts")
                        && path.to_string_lossy().replace('\\', "/").contains("/app/")
                    {
                        if let Some(parent) = path.parent() {
                            seen_pages.insert(parent.to_path_buf());
                        }
                    }
                }
            }
            "sql" => {
                let s = path.to_string_lossy().replace('\\', "/");
                if s.contains("/migrations/") || s.contains("/migration/") {
                    snap.sql_migrations += 1;
                }
            }
            "md" => snap.markdown_docs += 1,
            _ => {}
        }
    }
    snap.next_pages = seen_pages.len();

    snap.collection_ms = started.elapsed().as_millis();
    snap
}

static CACHE: Mutex<Option<(Instant, RepoSnapshot)>> = Mutex::new(None);

/// Snapshot cacheado (TTL 10 min). Bloqueante — en handlers async usar
/// `tokio::task::spawn_blocking`.
pub fn snapshot() -> RepoSnapshot {
    {
        let guard = CACHE.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((ts, snap)) = guard.as_ref() {
            if ts.elapsed() < SNAPSHOT_TTL {
                return snap.clone();
            }
        }
    }
    let snap = collect();
    let mut guard = CACHE.lock().unwrap_or_else(|e| e.into_inner());
    *guard = Some((Instant::now(), snap.clone()));
    snap
}

/// Digest compacto del snapshot para prompts LLM (~2-3KB).
pub fn digest(snap: &RepoSnapshot) -> String {
    let mut d = String::new();
    d.push_str(&format!(
        "REPO: {}\nWorkspace members ({}): {}\n",
        snap.root,
        snap.workspace_members.len(),
        snap.workspace_members.join(", ")
    ));
    d.push_str(&format!(
        "Código: {} archivos .rs ({} líneas), {} archivos .ts/.tsx ({} líneas)\n",
        snap.rust_files, snap.rust_loc, snap.ts_files, snap.ts_loc
    ));
    d.push_str(&format!(
        "Tests: {} archivos, {} funciones de test | TODO/FIXME: {} | unwrap/expect en Rust: {}\n",
        snap.test_files, snap.test_functions, snap.todo_markers, snap.unwrap_calls
    ));
    d.push_str(&format!(
        "Superficies: {} rutas Express, {} páginas Next.js, {} migraciones SQL, {} docs .md\n",
        snap.api_route_files, snap.next_pages, snap.sql_migrations, snap.markdown_docs
    ));
    d.push_str(&format!(
        "Módulos rust-sidecar declarados: {} | wireados (nombre visible en main/lib/api): {} | candidatos huérfanos: {}\n",
        snap.rust_sidecar_modules_declared.len(),
        snap.rust_sidecar_modules_wired.len(),
        snap.rust_sidecar_modules_orphan_candidates.len()
    ));
    if !snap.rust_sidecar_modules_orphan_candidates.is_empty() {
        let list: Vec<&str> = snap
            .rust_sidecar_modules_orphan_candidates
            .iter()
            .take(40)
            .map(|s| s.as_str())
            .collect();
        d.push_str(&format!("Huérfanos candidatos: {}\n", list.join(", ")));
    }
    if snap.rust_loc + snap.ts_loc > 0 {
        let test_ratio = if snap.rust_files + snap.ts_files > 0 {
            snap.test_files as f64 / (snap.rust_files + snap.ts_files) as f64
        } else {
            0.0
        };
        d.push_str(&format!("Ratio archivos de test / código: {:.3}\n", test_ratio));
    }
    d
}
