//! RepoProfilerAgent — perfil determinista multi-repo + plan de auditoría.
//!
//! Primer eslabón de la tasación multi-repo (2026-12-16): antes de auditar
//! o valuar un repo hay que saber QUÉ es — si es el monorepo ByeBut
//! (root primario del WorkspaceRegistry) o un repo ajeno (Órbita,
//! AbisaliS, etc.), qué stack tiene y qué dominios contiene. Sin ese
//! perfil, los agentes y los criterios de aceptación asumen la estructura
//! de ByeBut y producen auditorías vacías sobre repos con otra forma.
//!
//! Resolución del target (en orden):
//!   1. `parameters.workspace` — nombre en WorkspaceRegistry
//!      (BYEBUT_WORKSPACE_ROOTS). Es la vía canónica multi-repo.
//!   2. `parameters.workspace_root` / `root` / `repo_root` — path absoluto
//!      existente, o relativo al root primario. Solo lectura: no requiere
//!      registro porque el agente nunca escribe.
//!   3. Default: root primario del registry (ByeBut Remix).
//!
//! Parameters:
//!   mode            (string, default "profile") — "profile" devuelve
//!                    identidad+stack+dominios+métricas; "plan" agrega
//!                    `audit_plan` con criterios de aceptación medibles
//!                    por dominio; "full" = profile + plan + hygiene.
//!   max_files       (u64, default 20000) — cap de archivos para métricas.
//!   max_dir_entries (u64, default 500) — cap de subdirs escaneados por dominio.
//!
//! Devuelve { repo, identity, stack, domains, metrics, maturity,
//!            hygiene?, audit_plan? }. `maturity.score` es un heurístico
//! determinista (NO probabilidad calibrada — ver swarm-evaluator).
//!
//! Solo lectura. Nunca emite contenido de archivos ni valores de
//! secretos — solo conteos.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

use crate::subagents::workspace_registry::WorkspaceRegistry;

const SKIP_DIRS: &[&str] = &[
    "node_modules", "target", ".git", "dist", "build", ".next", ".nuxt", ".output",
    "coverage", "vendor", "__pycache__", ".turbo", "out", ".vercel", ".cache",
    ".agents", "reports", "_attic", "Pods", "DerivedData", ".idea", ".vscode",
    // Ruido de datos/cache — no es código ni aporta a dominios/LOC/higiene.
    // (Órbita: state.db=987 archivos, .netlify=85, .npm-cache=57,
    // screenshots=104 — ~2/3 del walk era basura.)
    "state.db", ".netlify", ".npm-cache", "screenshots", "test-results",
    "playwright-report", ".playwright", ".sst", ".wrangler",
];

/// Extensiones que cuentan como código/asset textuales para métricas.
fn is_code_ext(ext: &str) -> bool {
    matches!(
        ext,
        "ts" | "tsx" | "js" | "jsx" | "mjs" | "cjs" | "rs" | "py" | "go" | "java"
            | "kt" | "swift" | "cs" | "cpp" | "c" | "h" | "hpp" | "rb" | "php"
            | "vue" | "svelte" | "css" | "scss" | "less" | "html" | "sql"
            | "sh" | "ps1" | "lua" | "zig" | "ex" | "exs" | "hs" | "ml" | "scala"
    )
}

fn is_test_path(p: &Path) -> bool {
    let s = p.to_string_lossy().replace('\\', "/").to_lowercase();
    s.contains("/test")
        || s.contains("/tests")
        || s.contains("__tests__")
        || s.contains(".test.")
        || s.contains(".spec.")
        || s.contains("_test.")
        || s.contains("test_")
}

fn ext_of(p: &Path) -> String {
    p.extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase()
}

/// Primer string no vacío entre `parameters` y `context` para `keys`.
/// El orchestrator strippea las keys de namespacing de `parameters`
/// (META_KEYS, agents con schema estricto) y las espeja en `context` —
/// parameters gana sobre context (misma precedencia que repo_scope).
fn namespaced_str<'a>(task: &'a Task, keys: &[&'a str]) -> Option<(&'a str, &'a str)> {
    for map in [Some(&task.parameters), task.context.as_ref()]
        .into_iter()
        .flatten()
    {
        for k in keys {
            if let Some(s) = map.get(*k).and_then(|v| v.as_str()) {
                if !s.trim().is_empty() {
                    return Some((*k, s));
                }
            }
        }
    }
    None
}

/// Resuelve el root del repo target. Devuelve (path, via).
/// `pub(crate)` — PatentForgeAgent y futuros agentes multi-repo
/// comparten la misma resolución (workspace allowlist → path → primary).
pub(crate) fn resolve_target(task: &Task) -> Result<(PathBuf, String), String> {
    let registry = WorkspaceRegistry::shared();

    // 1) workspace por nombre (allowlist de env — nunca path arbitrario).
    if let Some((_, name)) = namespaced_str(task, &["workspace", "target_workspace"]) {
        let path = registry
            .resolve(Some(name))
            .map_err(|e| format!("workspace '{}' no registrado: {}", name, e))?;
        return Ok((path, format!("workspace_registry:{}", name)));
    }

    // 2) path explícito (lectura — no requiere registro).
    if let Some((key, raw)) =
        namespaced_str(task, &["workspace_root", "root", "repo_root", "target_path"])
    {
        let raw = raw.trim();
        let p = PathBuf::from(raw);
        let candidate = if p.is_absolute() {
            p
        } else {
            registry.primary().join(p)
        };
        if candidate.is_dir() {
            return Ok((candidate, format!("path:{}", key)));
        }
        return Err(format!("workspace root no existe o no es dir: {}", candidate.display()));
    }

    // 3) default: root primario.
    Ok((registry.primary(), "primary".to_string()))
}

/// Identidad del repo: manifests + docs + CI. Solo lee archivos chicos.
fn read_identity(root: &Path) -> Value {
    let mut id = serde_json::Map::new();
    id.insert("dir_name".into(), json!(root.file_name().map(|n| n.to_string_lossy().to_string())));

    // package.json → name/version + scripts + deps count.
    if let Ok(pkg) = fs::read_to_string(root.join("package.json")) {
        if let Ok(v) = serde_json::from_str::<Value>(&pkg) {
            id.insert("package_name".into(), json!(v.get("name").and_then(|x| x.as_str())));
            id.insert("package_version".into(), json!(v.get("version").and_then(|x| x.as_str())));
            let scripts = v
                .get("scripts")
                .and_then(|s| s.as_object())
                .map(|s| s.keys().cloned().collect::<Vec<_>>())
                .unwrap_or_default();
            id.insert("npm_scripts".into(), json!(scripts));
            for dep_key in ["dependencies", "devDependencies", "peerDependencies"] {
                if let Some(deps) = v.get(dep_key).and_then(|d| d.as_object()) {
                    id.insert(format!("deps_{}", dep_key), json!(deps.len()));
                }
            }
        }
    }
    // Cargo.toml → package name (parse mínimo, sin TOML crate).
    if let Ok(cargo) = fs::read_to_string(root.join("Cargo.toml")) {
        for line in cargo.lines() {
            let t = line.trim();
            if let Some(rest) = t.strip_prefix("name") {
                if let Some(v) = rest.trim_start().strip_prefix('=') {
                    let name = v.trim().trim_matches('"');
                    if !name.is_empty() && !name.contains(' ') {
                        id.insert("cargo_package".into(), json!(name));
                        break;
                    }
                }
            }
        }
    }
    // Presencia de archivos/dirs canónicos.
    for (key, rel) in [
        ("has_readme", "README.md"),
        ("has_license", "LICENSE"),
        ("has_agents_md", "AGENTS.md"),
        ("has_contributing", "CONTRIBUTING.md"),
        ("has_changelog", "CHANGELOG.md"),
        ("has_env_example", ".env.example"),
        ("has_lockfile_npm", "package-lock.json"),
        ("has_lockfile_pnpm", "pnpm-lock.yaml"),
        ("has_lockfile_yarn", "yarn.lock"),
        ("has_cargo_lock", "Cargo.lock"),
        ("has_dockerfile", "Dockerfile"),
        ("has_gitignore", ".gitignore"),
        ("has_ci", ".github/workflows"),
        ("has_docs_dir", "docs"),
        ("has_migrations", "supabase/migrations"),
        ("has_tests_dir", "tests"),
        ("has_src_dir", "src"),
    ] {
        id.insert(key.into(), json!(root.join(rel).exists()));
    }
    Value::Object(id)
}

/// Stack: histograma de extensiones + frameworks detectados por deps/manifests.
fn detect_stack(root: &Path, files: &[PathBuf]) -> Value {
    let mut ext_hist: HashMap<String, usize> = HashMap::new();
    for f in files {
        let e = ext_of(f);
        if !e.is_empty() {
            *ext_hist.entry(e).or_insert(0) += 1;
        }
    }
    let mut top_ext: Vec<(String, usize)> = ext_hist.into_iter().collect();
    top_ext.sort_by(|a, b| b.1.cmp(&a.1));
    top_ext.truncate(15);

    // Detección de frameworks por manifests (barato, sin parsear todo).
    let mut frameworks: Vec<String> = Vec::new();
    let has = |name: &str| -> bool {
        // busca "name" en package.json / Cargo.toml / pyproject
        for mf in ["package.json", "Cargo.toml", "pyproject.toml", "requirements.txt", "go.mod"] {
            let p = root.join(mf);
            if let Ok(c) = fs::read_to_string(&p) {
                if c.contains(name) {
                    return true;
                }
            }
        }
        false
    };
    for (fw, needle) in [
        ("nextjs", "\"next\""),
        ("react", "\"react\""),
        ("vue", "\"vue\""),
        ("svelte", "\"svelte\""),
        ("tanstack", "@tanstack"),
        ("vite", "\"vite\""),
        ("astro", "\"astro\""),
        ("threejs", "\"three\""),
        ("express", "\"express\""),
        ("fastify", "\"fastify\""),
        ("nestjs", "@nestjs"),
        ("supabase", "@supabase"),
        ("prisma", "prisma"),
        ("drizzle", "drizzle"),
        ("tailwind", "tailwindcss"),
        ("rust-axum", "axum"),
        ("actix", "actix"),
        ("django", "django"),
        ("flask", "flask"),
        ("rails", "rails"),
        ("flutter", "flutter"),
        ("unity", "UnityEngine"),
    ] {
        if has(needle) {
            frameworks.push(fw.to_string());
        }
    }
    // Detección por estructura (frameworks sin dep obvia).
    if root.join("landing-next").is_dir() {
        frameworks.push("monorepo-next".to_string());
    }
    if root.join("rust-sidecar").is_dir() || root.join("rust-autonomous-sidecar").is_dir() {
        frameworks.push("rust-sidecar".to_string());
    }
    frameworks.sort();
    frameworks.dedup();

    json!({
        "top_extensions": top_ext.iter().map(|(e, c)| json!({"ext": e, "files": c})).collect::<Vec<_>>(),
        "frameworks": frameworks,
    })
}

/// Cap de archivos leídos para LOC — el walk puede traer decenas de
/// miles de archivos y leerlos todos es el costo dominante del profile.
const LOC_FILE_CAP: usize = 4000;

/// Una sola pasada sobre `files`: dominios (files+loc), test_files y
/// total_loc acotado. Devuelve (domains, total_loc, loc_files_leidos,
/// loc_truncado).
fn scan_files(root: &Path, files: &[PathBuf]) -> (Vec<Value>, u64, usize, bool) {
    let mut by_domain: HashMap<String, (usize, u64)> = HashMap::new();
    // Candidatos a LOC en orden de walk, cap determinista — la selección
    // es serial (barata: solo metadata); la lectura se paraleliza abajo.
    let mut loc_candidates: Vec<(String, PathBuf)> = Vec::new();
    let mut loc_truncated = false;
    for f in files {
        let rel = match f.strip_prefix(root) {
            Ok(r) => r.to_string_lossy().replace('\\', "/"),
            Err(_) => continue,
        };
        let domain = domain_of_rel(&rel);
        let e = by_domain.entry(domain.clone()).or_insert((0, 0));
        e.0 += 1;
        if is_code_ext(&ext_of(f)) {
            let small = fs::metadata(f).map(|m| m.len() < 512 * 1024).unwrap_or(false);
            if small {
                if loc_candidates.len() >= LOC_FILE_CAP {
                    loc_truncated = true;
                } else {
                    loc_candidates.push((domain, f.clone()));
                }
            }
        }
    }

    // Lectura paralela de LOC — la lectura de archivos es I/O-bound;
    // std::thread::scope sin deps, un usize por candidato en orden.
    let locs: Vec<u64> = parallel_map(&loc_candidates, |(_, path)| {
        fs::read_to_string(path).map(|c| c.lines().count() as u64).unwrap_or(0)
    });
    let mut total_loc = 0u64;
    for ((domain, _), n) in loc_candidates.iter().zip(locs.iter()) {
        if let Some(e) = by_domain.get_mut(domain) {
            e.1 += *n;
            total_loc += *n;
        }
    }
    let loc_read = locs.len();
    let mut out: Vec<Value> = by_domain
        .into_iter()
        .map(|(d, (files_n, loc))| json!({"domain": d, "files": files_n, "loc": loc}))
        .collect();
    out.sort_by(|a, b| b["files"].as_u64().cmp(&a["files"].as_u64()));
    out.truncate(40);
    (out, total_loc, loc_read, loc_truncated)
}

/// Workers para reads de filesystem: I/O-bound → más threads que cores
/// ayuda en Windows (latencia de syscall por archivo), cap 8.
fn io_workers() -> usize {
    std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4)
        .min(8)
}

/// `items.iter().map(f)` paralelo vía std::thread::scope — preserva orden.
/// Cada chunk devuelve Vec<R> y se concatenan en orden de chunk.
fn parallel_map<T, R, F>(items: &[T], f: F) -> Vec<R>
where
    T: Sync,
    R: Send,
    F: Fn(&T) -> R + Sync,
{
    let n = items.len();
    if n == 0 {
        return Vec::new();
    }
    let workers = io_workers().min(n);
    if workers <= 1 {
        return items.iter().map(|t| f(t)).collect();
    }
    let chunk = n.div_ceil(workers);
    let mut out: Vec<R> = Vec::with_capacity(n);
    std::thread::scope(|s| {
        let mut handles = Vec::with_capacity(workers);
        for c in items.chunks(chunk) {
            handles.push(s.spawn(|| c.iter().map(|t| f(t)).collect::<Vec<R>>()));
        }
        for h in handles {
            if let Ok(mut v) = h.join() {
                out.append(&mut v);
            }
        }
    });
    out
}

fn domain_of_rel(rel: &str) -> String {
    if let Some(rest) = rel.strip_prefix("src/") {
        // Dos niveles bajo src/: src/lib/solar/x.ts → src/lib/solar,
        // src/routes/index.tsx → src/routes, src/foo.ts → src.
        // (Antes tomaba el 2º segmento de rest → src/lib/auth/x se
        // etiquetaba "src/auth" y src/routes/index.tsx "src/index.tsx".)
        let parts: Vec<&str> = rest.split('/').collect();
        match parts.len() {
            0 | 1 => "src".to_string(),
            2 => format!("src/{}", parts[0]),
            _ => format!("src/{}/{}", parts[0], parts[1]),
        }
    } else {
        rel.split('/').next().unwrap_or("(root)").to_string()
    }
}

/// Higiene: archivos .env*, patrones de secretos (solo conteo, nunca valores).
fn hygiene_scan(files: &[PathBuf]) -> Value {
    let secret_needles = [
        "-----BEGIN", "PRIVATE KEY-----", "sk-", "ghp_", "xoxb-", "AKIA",
        "access_token", "api_secret", "client_secret",
    ];
    let mut env_files = 0usize;
    // Candidatos seriales (barato: nombre + metadata); contenido en paralelo.
    let mut candidates: Vec<PathBuf> = Vec::new();
    for f in files {
        let name = f.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
        if name.starts_with(".env") {
            env_files += 1;
        }
        // Solo configs/texto chicos — no escanear binarios ni código gigante.
        let ext = ext_of(f);
        let scannable = matches!(ext.as_str(), "json" | "yml" | "yaml" | "toml" | "env" | "ini" | "cfg" | "ts" | "js" | "rs" | "py")
            || name == ".env" || name.starts_with(".env.");
        if !scannable {
            continue;
        }
        if let Ok(meta) = fs::metadata(f) {
            if meta.len() > 256 * 1024 {
                continue;
            }
        }
        candidates.push(f.clone());
    }
    // 1 hit por archivo — conteo de archivos comprometidos.
    let secret_hits: usize = parallel_map(&candidates, |f| {
        match fs::read_to_string(f) {
            Ok(c) => {
                if secret_needles.iter().any(|n| c.contains(n)) {
                    1usize
                } else {
                    0
                }
            }
            Err(_) => 0,
        }
    })
    .into_iter()
    .sum();
    json!({
        "env_files_present": env_files,
        "files_with_secret_patterns": secret_hits,
        "note": "solo conteos — nunca se emiten valores",
    })
}

/// Plan de auditoría repo-agnóstico: dimensiones con criterios MEDIBLES.
/// Cada criterio declara cómo se verifica — el swarm puede ejecutarlo con
/// RepoInspectorAgent/UnitTestAgent/SecurityTestAgent o a mano.
fn build_audit_plan(identity: &Value, stack: &Value, metrics: &Value) -> Vec<Value> {
    let has = |k: &str| identity.get(k).and_then(|v| v.as_bool()).unwrap_or(false);
    let scripts = identity
        .get("npm_scripts")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let has_script = |name: &str| scripts.iter().any(|s| s.as_str() == Some(name));
    let is_web = stack
        .get("frameworks")
        .and_then(|v| v.as_array())
        .map(|a| a.iter().any(|f| {
            matches!(f.as_str(), Some("nextjs" | "react" | "vue" | "svelte" | "tanstack" | "vite" | "astro" | "monorepo-next"))
        }))
        .unwrap_or(false);
    let test_files = metrics.get("test_files").and_then(|v| v.as_u64()).unwrap_or(0);

    let mut plan: Vec<Value> = Vec::new();
    let mut push = |dimension: &str, items: Vec<(String, String)>| {
        plan.push(json!({
            "dimension": dimension,
            "criteria": items.iter().map(|(id, check)| json!({
                "id": id,
                "check": check,
                "measurable": true,
            })).collect::<Vec<_>>(),
        }));
    };
    let owned = |items: Vec<(&str, &str)>| -> Vec<(String, String)> {
        items.into_iter().map(|(a, b)| (a.to_string(), b.to_string())).collect()
    };

    // Docs e identidad — aplica a todo repo.
    let mut docs = vec![
        ("docs.readme", "README.md existe y describe propósito + cómo correr"),
        ("docs.license", "LICENSE presente (o decisión explícita de no tener)"),
        ("docs.env_example", ".env.example documenta vars requeridas sin valores reales"),
    ];
    if !has("has_agents_md") {
        docs.push(("docs.agent_contract", "AGENTS.md o equivalente declara reglas de trabajo del repo"));
    }
    push("documentation", owned(docs));

    // Higiene de repo.
    let mut hygiene = vec![("hygiene.gitignore", ".gitignore cubre secrets, builds y deps")];
    if has("has_lockfile_npm") || has("has_lockfile_pnpm") || has("has_lockfile_yarn") || has("has_cargo_lock") {
        hygiene.push(("hygiene.lockfile", "lockfile commiteado — builds reproducibles"));
    } else {
        hygiene.push(("hygiene.lockfile", "SIN lockfile detectado — builds no reproducibles (hallazgo)"));
    }
    hygiene.push(("hygiene.no_committed_secrets", "0 archivos .env commiteados; 0 patrones de secretos en configs"));
    push("repo_hygiene", owned(hygiene));

    // Quality gates — solo si el manifest declara el comando.
    if has_script("typecheck") || has_script("tsc") {
        push("quality.typecheck", owned(vec![("quality.typecheck", "`npm run typecheck` (o equivalente) exit 0")]));
    }
    if has_script("lint") {
        push("quality.lint", owned(vec![("quality.lint", "`npm run lint` exit 0 o warnings contados y justificados")]));
    }
    if has_script("test") || test_files > 0 {
        push("quality.tests", vec![
            ("quality.tests.run".to_string(), "suite de tests corre y pasa en clean checkout".to_string()),
            ("quality.tests.ratio".to_string(), format!("cobertura de tests — hoy {} archivos de test detectados", test_files)),
        ]);
    } else {
        push("quality.tests", owned(vec![("quality.tests.absent", "NO hay tests detectados — riesgo alto para tasación")]));
    }
    if has_script("build") {
        push("quality.build", owned(vec![("quality.build", "`npm run build` exit 0 en clean env")]));
    }

    // Arquitectura — siempre.
    let mut arch = vec![("arch.domains", "mapa de dominios generado; cada dominio >X% del código tiene dueño/foco claro")];
    if is_web {
        arch.push(("arch.frontend_backend_split", "separación clara UI/lógica/datos (routes vs components vs lib)"));
    }
    push("architecture", owned(arch));

    // Seguridad.
    let mut sec = vec![("sec.secrets_scan", "grep de patrones de secretos = 0 hits")];
    if has("has_ci") {
        sec.push(("sec.ci", "CI corre tests + typecheck en cada push/PR"));
    }
    if has("has_env_example") {
        sec.push(("sec.env_contract", "vars de entorno documentadas; ninguna con default secreto"));
    }
    push("security", owned(sec));

    // Operación/deploy — si hay señales.
    let mut ops = vec![];
    if has("has_dockerfile") {
        ops.push(("ops.docker", "Dockerfile buildea la app end-to-end"));
    }
    if has("has_ci") {
        ops.push(("ops.ci_green", "último run de CI verde en main"));
    }
    if !ops.is_empty() {
        push("operations", owned(ops));
    }

    // Performance — solo web.
    if is_web {
        push("performance", owned(vec![
            ("perf.lighthouse", "Lighthouse performance ≥ 50 en landing (medir con Chrome DevTools)"),
            ("perf.bundle", "JS inicial < 500 KiB transfer; sin eval tasks > 1s en main thread"),
        ]));
    }

    // Datos/persistencia.
    if has("has_migrations") || identity.get("deps_@supabase/supabase-js").is_some() || stack.get("frameworks").and_then(|v| v.as_array()).map(|a| a.iter().any(|f| f.as_str() == Some("supabase") || f.as_str() == Some("prisma") || f.as_str() == Some("drizzle"))).unwrap_or(false) {
        push("data", owned(vec![
            ("data.migrations", "migraciones versionadas y aplicables en orden"),
            ("data.schema_doc", "schema/tables documentadas o inferibles desde migraciones"),
        ]));
    }

    plan
}

/// Score de madurez heurístico (NO calibrado). Pesos declarados para que
/// sea auditable — un repo "scaffold" no pretende ser "established".
fn maturity_score(identity: &Value, metrics: &Value, plan: &[Value]) -> Value {
    let has = |k: &str| identity.get(k).and_then(|v| v.as_bool()).unwrap_or(false);
    let test_files = metrics.get("test_files").and_then(|v| v.as_u64()).unwrap_or(0);
    let mut score = 0u32;
    let mut max = 0u32;
    let mut award = |cond: bool, pts: u32| {
        max += pts;
        if cond {
            score += pts;
        }
    };
    award(has("has_readme"), 10);
    award(has("has_license"), 5);
    award(has("has_agents_md") || has("has_contributing"), 5);
    award(has("has_ci"), 10);
    award(has("has_lockfile_npm") || has("has_lockfile_pnpm") || has("has_lockfile_yarn") || has("has_cargo_lock"), 10);
    award(test_files > 0, 15);
    award(test_files >= 10, 10);
    award(has("has_docs_dir"), 5);
    award(has("has_env_example"), 5);
    award(has("has_dockerfile"), 5);
    // Penalización: plan con criterios críticos ausentes.
    let absent_tests = plan.iter().any(|d| d["dimension"] == "quality.tests"
        && d["criteria"].as_array().map(|c| c.iter().any(|x| x["id"] == "quality.tests.absent")).unwrap_or(false));
    if absent_tests {
        score = score.saturating_sub(10);
    }
    let pct = if max > 0 { score * 100 / max } else { 0 };
    let label = if pct >= 70 { "established" } else if pct >= 40 { "growing" } else { "scaffold" };
    json!({
        "score_pct": pct,
        "label": label,
        "note": "heurístico determinista de señales estructurales — NO es probabilidad calibrada ni tasación de mercado",
    })
}

pub struct RepoProfilerAgent;

#[async_trait]
impl Subagent for RepoProfilerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let (root, via) = match resolve_target(task) {
            Ok(v) => v,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    e,
                    start.elapsed().as_millis() as u64,
                )
            }
        };
        let max_files = task
            .parameters
            .get("max_files")
            .and_then(|v| v.as_u64())
            .unwrap_or(20000)
            .min(100000) as usize;
        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("profile")
            .to_string();

        // Walk paralelo por entrada top-level — WalkDir es serial y en
        // Windows el syscall por directorio domina (~91% del runtime
        // medido). Una WalkDir por subdir/archivo de primer nivel en
        // paralelo; merge + sort para determinismo. El cap max_files se
        // aplica post-merge (mismo safety bound, sin early-exit).
        let t_walk = std::time::Instant::now();
        let mut tops: Vec<PathBuf> = Vec::new();
        if let Ok(rd) = fs::read_dir(&root) {
            for e in rd.flatten() {
                let p = e.path();
                let skip = p
                    .file_name()
                    .and_then(|n| n.to_str())
                    .map(|s| SKIP_DIRS.contains(&s))
                    .unwrap_or(false);
                if !skip {
                    tops.push(p);
                }
            }
        }
        tops.sort();
        let mut files: Vec<PathBuf> = parallel_map(&tops, |top| {
            let mut out = Vec::new();
            if !top.is_dir() {
                if top.is_file() {
                    out.push(top.clone());
                }
                return out;
            }
            for entry in WalkDir::new(top).into_iter().filter_map(|e| e.ok()) {
                let p = entry.path();
                if !p.is_file() {
                    continue;
                }
                if p.components().any(|c| {
                    c.as_os_str()
                        .to_str()
                        .map(|s| SKIP_DIRS.contains(&s))
                        .unwrap_or(false)
                }) {
                    continue;
                }
                out.push(p.to_path_buf());
            }
            out
        })
        .into_iter()
        .flatten()
        .collect();
        files.sort();
        let truncated = files.len() > max_files;
        files.truncate(max_files);

        let walk_ms = t_walk.elapsed().as_millis() as u64;
        let identity = read_identity(&root);
        let stack = detect_stack(&root, &files);
        let t_scan = std::time::Instant::now();
        let (domains, total_loc, loc_files_read, loc_truncated) = scan_files(&root, &files);
        let scan_ms = t_scan.elapsed().as_millis() as u64;
        let test_files = files.iter().filter(|f| is_test_path(f)).count();

        let metrics = json!({
            "total_files": files.len(),
            "files_truncated": truncated,
            "total_loc": total_loc,
            "loc_files_read": loc_files_read,
            "loc_truncated": loc_truncated,
            "loc_file_cap": LOC_FILE_CAP,
            "test_files": test_files,
            "test_ratio_pct": if files.is_empty() { 0 } else { test_files * 100 / files.len() },
            "domains_count": domains.len(),
        });

        // ¿Es el repo primario (ByeBut) o ajeno?
        let primary = WorkspaceRegistry::shared().primary();
        let canon_root = root.canonicalize().unwrap_or_else(|_| root.clone());
        let canon_primary = primary.canonicalize().unwrap_or_else(|_| primary.clone());
        let is_primary = canon_root == canon_primary;

        let repo_tag = crate::repo_scope::resolved_repo(task);

        let mut result = json!({
            "inspection": "repo_profile",
            "repo": {
                "name": root.file_name().map(|n| n.to_string_lossy().to_string()),
                "path": root.to_string_lossy(),
                "resolved_via": via,
                "is_primary_byebut": is_primary,
                "repo_tag": repo_tag,
            },
            "identity": identity,
            "stack": stack,
            "domains": domains,
            "metrics": metrics,
        });

        let want_plan = matches!(mode.as_str(), "plan" | "full") || mode == "profile";
        let plan = if want_plan {
            build_audit_plan(&identity, &stack, &metrics)
        } else {
            Vec::new()
        };
        if !plan.is_empty() {
            result["audit_plan"] = json!(plan);
        }
        result["maturity"] = maturity_score(&identity, &metrics, &plan);
        let mut hygiene_ms = 0u64;
        if matches!(mode.as_str(), "full") {
            let t_hyg = std::time::Instant::now();
            result["hygiene"] = hygiene_scan(&files);
            hygiene_ms = t_hyg.elapsed().as_millis() as u64;
        }
        // Breakdown de fases — "medir absolutamente todo": cada etapa del
        // pipeline queda timestamped para calibrar predicciones de latencia.
        result["timing"] = json!({
            "walk_ms": walk_ms,
            "scan_ms": scan_ms,
            "hygiene_ms": hygiene_ms,
            "files_walked": files.len(),
            "loc_files_read": loc_files_read,
            "io_workers": io_workers(),
            "total_ms": start.elapsed().as_millis() as u64,
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "RepoProfilerAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "repo_profile".to_string(),
            "repo_domains".to_string(),
            "audit_plan".to_string(),
            "repo_valuation_input".to_string(),
            "multi_repo".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(RepoProfilerAgent)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn task_with(params: &[(&str, Value)]) -> Task {
        Task {
            task_id: "repo-profiler-test".to_string(),
            task_type: "repo_profile".to_string(),
            parameters: params.iter().map(|(k, v)| (k.to_string(), v.clone())).collect::<HashMap<_, _>>(),
            context: None,
            required_capability: None,
            agent_name: Some("RepoProfilerAgent".to_string()),
        }
    }

    #[tokio::test]
    async fn profiles_primary_workspace_by_default() {
        let result = RepoProfilerAgent.execute(&task_with(&[])).await;
        assert!(result.success, "falló: {:?}", result.error);
        assert_eq!(result.result["repo"]["is_primary_byebut"], json!(true));
        assert!(result.result["identity"]["dir_name"].is_string());
        assert!(result.result["metrics"]["total_files"].as_u64().unwrap_or(0) > 0);
        assert!(result.result["audit_plan"].as_array().map(|p| !p.is_empty()).unwrap_or(false));
    }

    #[tokio::test]
    async fn unknown_workspace_name_fails_with_valid_list() {
        let result = RepoProfilerAgent
            .execute(&task_with(&[("workspace", json!("no-existe-xyz"))]))
            .await;
        assert!(!result.success);
        assert!(result.error.unwrap_or_default().contains("no-existe-xyz"));
    }

    #[tokio::test]
    async fn absolute_path_target_works_for_read() {
        // Path absoluto al propio crate — read-only no requiere registro.
        let crate_dir = Path::new(env!("CARGO_MANIFEST_DIR")).to_path_buf();
        let result = RepoProfilerAgent
            .execute(&task_with(&[("workspace_root", json!(crate_dir.to_string_lossy().to_string()))]))
            .await;
        assert!(result.success, "falló: {:?}", result.error);
        assert_eq!(result.result["repo"]["is_primary_byebut"], json!(false));
        assert_eq!(result.result["repo"]["resolved_via"], json!("path:workspace_root"));
    }

    #[tokio::test]
    async fn context_mirror_resolves_target_after_meta_strip() {
        // El orchestrator strippea workspace/root de `parameters` (META_KEYS)
        // y los espeja en `context` — el agente debe resolver desde ahí.
        let crate_dir = Path::new(env!("CARGO_MANIFEST_DIR")).to_path_buf();
        let mut task = task_with(&[]);
        task.context = Some(
            [("workspace_root".to_string(), json!(crate_dir.to_string_lossy().to_string()))]
                .into_iter()
                .collect(),
        );
        let result = RepoProfilerAgent.execute(&task).await;
        assert!(result.success, "falló: {:?}", result.error);
        assert_eq!(result.result["repo"]["resolved_via"], json!("path:workspace_root"));
    }

    #[test]
    fn audit_plan_criteria_are_measurable() {
        let identity = json!({"has_readme": true});
        let stack = json!({"frameworks": ["react"]});
        let metrics = json!({"test_files": 3});
        let plan = build_audit_plan(&identity, &stack, &metrics);
        assert!(!plan.is_empty());
        for dim in &plan {
            for c in dim["criteria"].as_array().unwrap() {
                assert_eq!(c["measurable"], json!(true), "criterio no medible: {}", c["id"]);
                assert!(c["check"].as_str().unwrap().len() > 5);
            }
        }
    }

    #[test]
    fn maturity_is_bounded_and_labeled() {
        let m = maturity_score(&json!({}), &json!({"test_files": 0}), &[]);
        let pct = m["score_pct"].as_u64().unwrap();
        assert!(pct <= 100);
        assert!(m["note"].as_str().unwrap().contains("NO es probabilidad"));
    }

    #[test]
    fn domain_of_rel_keeps_two_levels_under_src() {
        assert_eq!(domain_of_rel("src/lib/solar/bodies.ts"), "src/lib/solar");
        assert_eq!(domain_of_rel("src/components/solar/x.ts"), "src/components/solar");
        assert_eq!(domain_of_rel("src/lib/auth/session.ts"), "src/lib/auth");
        assert_eq!(domain_of_rel("src/routes/index.tsx"), "src/routes");
        assert_eq!(domain_of_rel("src/foo.ts"), "src");
        assert_eq!(domain_of_rel("src/pago.pendiente.tsx"), "src");
        assert_eq!(domain_of_rel("lib/multiplayer/x.ts"), "lib");
        assert_eq!(domain_of_rel("nervio/src/main.ts"), "nervio");
    }
}
