use serde_json;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use crate::hidden_command::hidden_command;

/// Verifies files written by CodeGenerationAgent
pub fn verify_written_files(written: &[(String, String)]) -> Result<(), String> {
    verify_written_files_with_baseline(written, &[])
}

/// Igual que `verify_written_files` pero además verifica que los archivos
/// que ya existían (baseline = contenido previo) no hayan perdido exports
/// públicos. Es el guardrail contra reescrituras ciegas que eliminan API
/// existente aunque el archivo siga compilando (incidente 2026-11-22).
pub fn verify_written_files_with_baseline(
    written: &[(String, String)],
    baseline: &[(String, String)],
) -> Result<(), String> {
    let workspace_root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
    verify_written_files_at(written, baseline, &workspace_root)
}

/// Variante root-aware para WriteEngine (multi-root): los checks de disco
/// (rustfmt/node/ts/python) corren contra `workspace_root` en vez del
/// monorepo. `landing-next` se usa como cwd de TS solo si existe dentro
/// del root — en roots secundarios cae al propio root (typescript puede
/// no resolver → run_ts_check fail-open exit 0, mismo criterio que hoy).
pub fn verify_written_files_at(
    written: &[(String, String)],
    baseline: &[(String, String)],
    workspace_root: &Path,
) -> Result<(), String> {
    let landing_next = workspace_root.join("landing-next");
    // rustfmt corre con cwd=landing-next (comportamiento histórico); en
    // roots secundarios sin landing-next cae al propio root.
    let rustfmt_cwd = if landing_next.is_dir() {
        landing_next
    } else {
        workspace_root.to_path_buf()
    };
    verify_written_files_inner(written, baseline, workspace_root, &rustfmt_cwd)
}

/// Verificación content-only para dry_run del WriteEngine: no puede correr
/// checks de disco (los archivos no se escribieron), así que valida lo
/// verificable en memoria — contenido no vacío, JSON parseable y
/// preservación de exports públicos vs baseline.
pub fn verify_content_only(
    written: &[(String, String)],
    baseline: &[(String, String)],
) -> Result<(), String> {
    let mut errors = Vec::new();
    for (path, content) in written {
        if let Some((_, old_content)) = baseline.iter().find(|(p, _)| p == path) {
            let missing = missing_public_exports(old_content, content);
            if !missing.is_empty() {
                errors.push(format!(
                    "{path}: la reescritura eliminaría exports públicos existentes: {}",
                    missing.join(", ")
                ));
            }
        }
        if content.trim().is_empty() {
            errors.push(format!("{path}: content is empty"));
            continue;
        }
        if path.rsplit('.').next().is_some_and(|e| e.eq_ignore_ascii_case("json")) {
            if let Err(err) = serde_json::from_str::<serde_json::Value>(content) {
                errors.push(format!("{path}: json parsing error - {err}"));
            }
        }
    }
    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors.join(" | "))
    }
}

fn verify_written_files_inner(
    written: &[(String, String)],
    baseline: &[(String, String)],
    workspace_root: &Path,
    rustfmt_cwd: &Path,
) -> Result<(), String> {
    let mut errors = Vec::new();

    for (path, content) in written {
        if let Some((_, old_content)) = baseline.iter().find(|(p, _)| p == path) {
            let missing = missing_public_exports(old_content, content);
            if !missing.is_empty() {
                errors.push(format!(
                    "{path}: la reescritura eliminó exports públicos existentes: {}",
                    missing.join(", ")
                ));
            }
        }
    }

    for (path, content) in written {
        if content.trim().is_empty() {
            errors.push(format!("{path}: content is empty"));
            continue;
        }

        let abs = workspace_root.join(path);
        match abs.extension().and_then(|ext| ext.to_str()) {
            Some("json") => {
                if let Err(err) = serde_json::from_str::<serde_json::Value>(content) {
                    errors.push(format!("{path}: json parsing error - {err}"));
                }
            }
            Some("rs") => {
                if let Err(err) = run_cmd("rustfmt", &["--edition", "2021", "--emit", "stdout", &abs.to_string_lossy()], rustfmt_cwd) {
                    errors.push(format!("{path}: rustfmt error - {err}"));
                }
            }
            Some("py") => {
                if let Err(err) = run_cmd("python", &["-m", "py_compile", &abs.to_string_lossy()], workspace_root) {
                    errors.push(format!("{path}: python compile error - {err}"));
                }
            }
            Some("js" | "mjs" | "cjs") => {
                if let Err(err) = run_cmd("node", &["--check", &abs.to_string_lossy()], workspace_root) {
                    errors.push(format!("{path}: node check error - {err}"));
                }
            }
            Some("ts" | "tsx" | "jsx") => {
                if let Err(err) = run_ts_check(&abs, workspace_root) {
                    errors.push(format!("{path}: ts check error - {err}"));
                }
            }
            _ => {}
        }
    }

    // Nivel 3 (BEC P0-2): los imports del contenido generado deben
    // resolver contra el repo real — deps declaradas en package.json /
    // Cargo.toml, aliases tsconfig→src, y paths relativos existentes.
    // Sin esto el oráculo inventaba módulos y el repair loop repetía
    // el mismo fallo (0/11 patches aprobados por alucinación de imports).
    let mut unresolved_total = 0usize;
    for (path, content) in written {
        let abs = workspace_root.join(path);
        let is_js = matches!(
            abs.extension().and_then(|e| e.to_str()),
            Some("ts" | "tsx" | "js" | "jsx" | "mjs" | "cjs")
        );
        let is_rs = abs
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("rs"));
        if !is_js && !is_rs {
            continue;
        }
        let bad = unresolved_imports_for(path, content, workspace_root);
        if !bad.is_empty() {
            unresolved_total += bad.len();
            tracing::warn!(
                "codegen_verifier: {} unresolved import(s) en {path}: {}",
                bad.len(),
                bad.join(", ")
            );
            for spec in bad {
                errors.push(format!("{path}: unresolved_import '{spec}'"));
            }
        }
    }
    if unresolved_total > 0 {
        tracing::warn!(
            "codegen_verifier: {unresolved_total} import(s) alucinado(s) bloqueados en esta verificación"
        );
    }

    // Nivel 4: typecheck TS real por proyecto. `run_ts_check` solo hace
    // transpileModule (sintaxis) — acá corre `tsc --noEmit` del tsconfig
    // más cercano a cada archivo escrito y se filtran los diagnósticos a
    // esos archivos. Fail-open: sin typescript instalado o timeout → skip.
    for err in project_typecheck_errors(written, workspace_root) {
        errors.push(err);
    }

    // BEC P0-4 — baseline A/B de hallucination rate: cada verify run
    // deja una línea JSONL con denominador (archivos code, imports no
    // resueltos, errores totales, pass/fail). Sin denominador no se
    // puede probar que el manifest/verifier bajó la alucinación.
    record_verify_metric(written, workspace_root, unresolved_total, &errors);

    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors.join(" | "))
    }
}

/// Append de una métrica de verify a `.local-runtime/codegen_verify_metrics.jsonl`
/// del monorepo (observabilidad central aunque el workspace verificado sea
/// multi-repo). Fail-open total: la métrica nunca rompe la verificación.
fn record_verify_metric(
    written: &[(String, String)],
    workspace_root: &Path,
    unresolved_imports: usize,
    errors: &[String],
) {
    use std::io::Write;
    let code_files = written
        .iter()
        .filter(|(p, _)| {
            matches!(
                Path::new(p)
                    .extension()
                    .and_then(|e| e.to_str())
                    .unwrap_or("")
                    .to_ascii_lowercase()
                    .as_str(),
                "ts" | "tsx" | "js" | "jsx" | "mjs" | "cjs" | "rs"
            )
        })
        .count();
    if written.is_empty() {
        return;
    }
    let ts_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let record = serde_json::json!({
        "ts_ms": ts_ms,
        "workspace": workspace_root.file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
        "files": written.len(),
        "code_files": code_files,
        "unresolved_imports": unresolved_imports,
        "errors": errors.len(),
        "passed": errors.is_empty(),
    });
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".local-runtime");
    let _ = fs::create_dir_all(&dir);
    if let Ok(mut f) = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join("codegen_verify_metrics.jsonl"))
    {
        let _ = writeln!(f, "{record}");
    }
}

/// Typecheck real por proyecto: agrupa los `.ts/.tsx/.jsx` escritos por el
/// `tsconfig.json` más cercano (dentro de workspace_root) y corre
/// `node <typescript>/bin/tsc --noEmit -p tsconfig.json --pretty false`
/// con timeout. Solo reporta errores cuyo archivo es uno de los escritos.
/// Máximo 2 proyectos por verificación (los writes reales son focalizados).
fn project_typecheck_errors(
    written: &[(String, String)],
    workspace_root: &Path,
) -> Vec<String> {
    use std::collections::{BTreeMap, BTreeSet};

    // proyecto (dir con tsconfig) → paths escritos (relativos al proyecto)
    let mut by_project: BTreeMap<PathBuf, BTreeSet<String>> = BTreeMap::new();
    for (path, _) in written {
        let abs = workspace_root.join(path);
        let ext = abs
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !matches!(ext.as_str(), "ts" | "tsx" | "jsx") {
            continue;
        }
        let Some(dir) = abs.parent() else { continue };
        let mut proj: Option<PathBuf> = None;
        for anc in dir.ancestors() {
            if !anc.starts_with(workspace_root) {
                break;
            }
            if anc.join("tsconfig.json").is_file() {
                proj = Some(anc.to_path_buf());
                break;
            }
        }
        let Some(proj_dir) = proj else { continue };
        // path del archivo relativo al proyecto, en ambas separadoras
        let rel = abs
            .strip_prefix(&proj_dir)
            .unwrap_or(abs.as_path())
            .to_string_lossy()
            .replace('\\', "/");
        by_project.entry(proj_dir).or_default().insert(rel);
    }
    if by_project.is_empty() {
        return Vec::new();
    }

    let mut errors: Vec<String> = Vec::new();
    for (proj_dir, rel_files) in by_project.into_iter().take(2) {
        // typescript debe estar instalado (proyecto o raíz) — si no,
        // npx podría fetchear de red: skip honesto.
        let ts_pkg = [
            proj_dir.join("node_modules").join("typescript"),
            workspace_root.join("node_modules").join("typescript"),
        ]
        .into_iter()
        .find(|p| p.join("bin").join("tsc").is_file());
        let Some(ts_pkg) = ts_pkg else { continue };

        let output = match run_tsc_bounded(&ts_pkg, &proj_dir) {
            Ok(o) => o,
            Err(_) => continue, // timeout/binario caído → fail-open
        };

        let mut per_file: std::collections::HashMap<String, usize> =
            std::collections::HashMap::new();
        for line in output.lines() {
            if !line.contains("error TS") {
                continue;
            }
            // formato tsc pretty=false: "ruta/relativa.ts(l,c): error TSnnnn: msg"
            let Some((file_part, msg_part)) = line.split_once(": error") else {
                continue;
            };
            let file_token = file_part
                .split('(')
                .next()
                .unwrap_or("")
                .trim()
                .replace('\\', "/");
            // matchea si el token es uno de los archivos escritos o
            // termina con su path relativo (tsc puede emitir absoluto).
            let hit = rel_files.iter().any(|rf| {
                file_token == *rf
                    || file_token.ends_with(rf.as_str())
                    || rf.ends_with(file_token.as_str()) && !file_token.is_empty()
            });
            if !hit {
                continue;
            }
            let count = per_file.entry(file_token.clone()).or_insert(0);
            if *count >= 5 || errors.len() >= 15 {
                continue;
            }
            *count += 1;
            let msg: String = msg_part.trim().chars().take(200).collect();
            errors.push(format!("tsc: {file_token}: error{msg}"));
        }
    }
    errors
}

/// Corre `node <ts_pkg>/bin/tsc --noEmit -p tsconfig.json --pretty false`
/// con timeout de 240s. Devuelve stdout+stderr combinados.
fn run_tsc_bounded(ts_pkg: &Path, project_dir: &Path) -> Result<String, String> {
    use std::process::Stdio;
    use std::time::{Duration, Instant};

    let tsc_bin = ts_pkg.join("bin").join("tsc");
    let mut child = hidden_command("node")
        .arg(&tsc_bin)
        .args(["--noEmit", "-p", "tsconfig.json", "--pretty", "false"])
        .current_dir(project_dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;

    let deadline = Instant::now() + Duration::from_secs(240);
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if Instant::now() < deadline => {
                std::thread::sleep(Duration::from_millis(250));
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("tsc timeout (>240s)".to_string());
            }
        }
    }
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    let mut text = String::from_utf8_lossy(&out.stdout).to_string();
    text.push_str(&String::from_utf8_lossy(&out.stderr));
    Ok(text)
}

/// Extensiones que un import relativo/alias puede resolver en disco.
const RESOLVE_EXTS: &[&str] = &[
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".css", ".scss", ".sass", ".less",
    ".svg", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".ico", ".wasm", ".mp3", ".mp4",
    ".webm", ".woff", ".woff2", ".ttf", ".otf", ".eot", ".glsl", ".vert", ".frag",
];

const INDEX_EXTS: &[&str] = &[".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json"];

/// Specifiers de import de un contenido JS/TS: `from 'x'`, `import 'x'`,
/// `import('x')`, `require('x')`. Dedup, sin imports dinámicos de
/// template ni URLs externas.
fn js_import_specifiers(content: &str) -> Vec<String> {
    use regex::Regex;
    let mut specs: Vec<String> = Vec::new();
    let push = |s: &str, specs: &mut Vec<String>| {
        let s = s.trim();
        if s.is_empty()
            || s.starts_with("data:")
            || s.starts_with("http:")
            || s.starts_with("https:")
            || s.starts_with("node:")
        {
            return;
        }
        if !specs.iter().any(|e| e == s) {
            specs.push(s.to_string());
        }
    };
    let from = Regex::new(r#"\bfrom\s*['"]([^'"]+)['"]"#).expect("Regex::new(r#'\\bfrom\\s*['']([^'']+)['']'#) must succeed");
    for cap in from.captures_iter(content) {
        push(&cap[1], &mut specs);
    }
    let side_effect = Regex::new(r#"(?m)^\s*import\s*['"]([^'"]+)['"]"#).expect("Regex::new(r#'(?m)^\\s*import\\s*['']([^'']+)['']'#) must succeed");
    for cap in side_effect.captures_iter(content) {
        push(&cap[1], &mut specs);
    }
    let dynamic = Regex::new(r#"\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)"#).expect("Regex::new(r#'\\bimport\\s*\\(\\s*['']([^'']+)['']\\s*\\)'#) must succeed");
    for cap in dynamic.captures_iter(content) {
        push(&cap[1], &mut specs);
    }
    let require = Regex::new(r#"\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)"#).expect("Regex::new(r#'\\brequire\\s*\\(\\s*['']([^'']+)['']\\s*\\)'#) must succeed");
    for cap in require.captures_iter(content) {
        push(&cap[1], &mut specs);
    }
    specs
}

/// Primer segmento `use`/`pub use` de un archivo Rust (externos solamente;
/// crate/self/super/std se filtran después).
fn rs_import_crates(content: &str) -> Vec<String> {
    use regex::Regex;
    let re = Regex::new(r#"(?m)^\s*(?:pub(?:\([^)]*\))?\s+)?use\s+([A-Za-z_][\w]*)"#).expect("let re = Regex::new(r#'(?m)^\\s*(?:pub(?:\\([^)]*\\))?\\s+)?use\\ must succeed");
    let mut crates: Vec<String> = Vec::new();
    for cap in re.captures_iter(content) {
        let name = cap[1].replace('-', "_");
        if !crates.iter().any(|c| *c == name) {
            crates.push(name);
        }
    }
    crates
}

/// Names de crates declarados en el Cargo.toml más cercano a `dir`
/// (camina hacia arriba pero no sale de `workspace_root`).
fn cargo_dep_names(dir: &Path, workspace_root: &Path) -> std::collections::HashSet<String> {
    use std::collections::HashSet;
    let mut names = HashSet::new();
    for anc in dir.ancestors() {
        if !anc.starts_with(workspace_root) {
            break;
        }
        let manifest = anc.join("Cargo.toml");
        if !manifest.is_file() {
            continue;
        }
        if let Ok(raw) = fs::read_to_string(&manifest) {
            let mut in_dep = false;
            for line in raw.lines() {
                let line = line.trim();
                if line.starts_with('[') {
                    in_dep = line.contains("dependencies");
                    continue;
                }
                if !in_dep || line.is_empty() || line.starts_with('#') {
                    continue;
                }
                if let Some((key, _)) = line.split_once('=') {
                    let key = key.trim().trim_matches('"').trim_matches('\'');
                    if !key.is_empty()
                        && key
                            .chars()
                            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
                    {
                        names.insert(key.replace('-', "_"));
                    }
                }
            }
        }
        break; // solo el manifiesto más cercano
    }
    names
}

/// Deps npm declaradas en el package.json más cercano a `dir`.
fn npm_dep_names(dir: &Path, workspace_root: &Path) -> std::collections::HashSet<String> {
    use std::collections::HashSet;
    let mut names = HashSet::new();
    for anc in dir.ancestors() {
        if !anc.starts_with(workspace_root) {
            break;
        }
        let manifest = anc.join("package.json");
        if !manifest.is_file() {
            continue;
        }
        if let Ok(raw) = fs::read_to_string(&manifest) {
            if let Ok(pkg) = serde_json::from_str::<serde_json::Value>(&raw) {
                for section in [
                    "dependencies",
                    "devDependencies",
                    "peerDependencies",
                    "optionalDependencies",
                ] {
                    if let Some(obj) = pkg.get(section).and_then(|v| v.as_object()) {
                        names.extend(obj.keys().cloned());
                    }
                }
            }
        }
        break;
    }
    names
}

/// ¿`base` resuelve a un archivo o dir-index real en disco?
/// Cubre: path con extensión exacta, path sin extensión (+RESOLVE_EXTS)
/// y directorio con index.* (INDEX_EXTS).
/// Además mapea specifiers ESM `.js`/`.jsx`/`.mjs`/`.cjs` a sus fuentes
/// `.ts`/`.tsx`/`.mts`/`.cts` — convención nodenext/bundler usada en
/// `server/` (un `import '../types.js'` apunta a `types.ts`).
fn path_resolves(base: &Path) -> bool {
    if path_resolves_exact(base) {
        return true;
    }
    if let Some(ts_variant) = ts_variant_for_js_spec(base) {
        return path_resolves_exact(&ts_variant);
    }
    false
}

fn path_resolves_exact(base: &Path) -> bool {
    if base.is_file() {
        return true;
    }
    for ext in RESOLVE_EXTS {
        let mut with_ext = base.as_os_str().to_os_string();
        with_ext.push(ext);
        if Path::new(&with_ext).is_file() {
            return true;
        }
    }
    if base.is_dir() {
        for ext in INDEX_EXTS {
            if base.join(format!("index{}", ext)).is_file() {
                return true;
            }
        }
    }
    false
}

/// Si `base` termina en una extensión JS de specifier ESM, devuelve el
/// path con la extensión TS equivalente (`.js`→`.ts`, `.jsx`→`.tsx`,
/// `.mjs`→`.mts`, `.cjs`→`.cts`).
fn ts_variant_for_js_spec(base: &Path) -> Option<PathBuf> {
    let s = base.to_string_lossy();
    let (stem, ts_ext) = if let Some(stem) = s.strip_suffix(".js") {
        (stem, ".ts")
    } else if let Some(stem) = s.strip_suffix(".jsx") {
        (stem, ".tsx")
    } else if let Some(stem) = s.strip_suffix(".mjs") {
        (stem, ".mts")
    } else if let Some(stem) = s.strip_suffix(".cjs") {
        (stem, ".cts")
    } else {
        return None;
    };
    Some(PathBuf::from(format!("{}{}", stem, ts_ext)))
}

/// Builtins de Node.js sin prefijo `node:` — `import fs from 'fs'` es
/// válido en .js/.mjs y no debe exigir dep en package.json. El extractor
/// ya saltea los `node:` explícitos; acá cubrimos la forma bare.
const NODE_BUILTINS: &[&str] = &[
    "assert", "async_hooks", "buffer", "child_process", "cluster", "console",
    "constants", "crypto", "dgram", "diagnostics_channel", "dns", "domain",
    "events", "fs", "http", "http2", "https", "inspector", "module", "net",
    "os", "path", "perf_hooks", "process", "punycode", "querystring",
    "readline", "repl", "stream", "string_decoder", "sys", "timers", "tls",
    "trace_events", "tty", "url", "util", "v8", "vm", "wasi",
    "worker_threads", "zlib",
];

/// Subpaths válidos de builtins (`fs/promises`, `stream/web`, etc.).
const NODE_BUILTIN_SUBPATHS: &[&str] = &[
    "assert/strict",
    "dns/promises",
    "fs/promises",
    "path/posix",
    "path/win32",
    "readline/promises",
    "stream/consumers",
    "stream/promises",
    "stream/web",
    "timers/promises",
    "util/types",
];

fn is_node_builtin_spec(spec: &str) -> bool {
    NODE_BUILTINS.contains(&spec)
        || NODE_BUILTIN_SUBPATHS.contains(&spec)
        || spec
            .strip_prefix("node:")
            .map(|s| NODE_BUILTINS.contains(&s) || NODE_BUILTIN_SUBPATHS.contains(&s))
            .unwrap_or(false)
}

/// Bare specifier npm: ¿está declarado como dep o existe en node_modules?
fn npm_spec_allowed(spec: &str, deps: &std::collections::HashSet<String>, workspace_root: &Path) -> bool {
    // spec puede ser "pkg", "@scope/pkg", "pkg/sub/path" — la dep
    // declarada es el prefijo del paquete.
    let pkg_name = if spec.starts_with('@') {
        spec.split('/').take(2).collect::<Vec<_>>().join("/")
    } else {
        spec.split('/').next().unwrap_or(spec).to_string()
    };
    if deps.contains(&pkg_name) {
        return true;
    }
    // Subpath de una dep declarada: "react/jsx-runtime" con dep "react".
    if deps.iter().any(|d| spec == d || spec.starts_with(&format!("{d}/"))) {
        return true;
    }
    workspace_root
        .join("node_modules")
        .join(&pkg_name)
        .exists()
}

/// Imports del contenido que NO resuelven contra el workspace real.
/// Devuelve los specifiers/ crates alucinados (dedup, orden estable).
/// `pub` para tests — el verifier la usa por archivo escrito.
pub fn unresolved_imports_for(
    path: &str,
    content: &str,
    workspace_root: &Path,
) -> Vec<String> {
    let abs = workspace_root.join(path);
    let file_dir = abs.parent().map(Path::to_path_buf).unwrap_or_default();
    let ext = abs
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    if matches!(ext.as_str(), "ts" | "tsx" | "js" | "jsx" | "mjs" | "cjs") {
        let specs = js_import_specifiers(content);
        if specs.is_empty() {
            return Vec::new();
        }
        let deps = npm_dep_names(&file_dir, workspace_root);
        // Raíz "src" del paquete más cercano para aliases (@/, #/, etc.).
        let mut src_roots: Vec<PathBuf> = Vec::new();
        for anc in file_dir.ancestors() {
            if !anc.starts_with(workspace_root) {
                break;
            }
            if anc.join("package.json").is_file() {
                src_roots.push(anc.join("src"));
                src_roots.push(anc.to_path_buf());
                break;
            }
        }
        src_roots.push(workspace_root.join("src"));
        src_roots.push(workspace_root.join("landing-next").join("src"));

        let mut bad: Vec<String> = Vec::new();
        for spec in specs {
            // Builtins de Node (`fs`, `path`, `fs/promises`...): válidos
            // siempre en runtime Node, no requieren dep declarada.
            if is_node_builtin_spec(&spec) {
                continue;
            }
            let resolved = if spec.starts_with("./") || spec.starts_with("../") {
                path_resolves(&file_dir.join(&spec))
            } else if spec.starts_with('/') {
                // Absolute-ish alias: probar contra src roots.
                let rest = spec.trim_start_matches('/');
                src_roots.iter().any(|r| path_resolves(&r.join(rest)))
            } else {
                // Bare o alias (@/, ~/, #/, etc.): deps declaradas,
                // node_modules, o resolución bajo src roots (aliases
                // tsconfig). Se prueban varias formas del specifier.
                npm_spec_allowed(&spec, &deps, workspace_root)
                    || {
                        let candidates = [
                            spec.trim_start_matches("@/").to_string(),
                            spec.trim_start_matches("~/").to_string(),
                            spec.trim_start_matches('#').trim_start_matches('/').to_string(),
                            spec.trim_start_matches('/').to_string(),
                            spec.clone(),
                        ];
                        src_roots.iter().any(|r| {
                            candidates
                                .iter()
                                .any(|c| !c.is_empty() && path_resolves(&r.join(c)))
                        })
                    }
            };
            if !resolved {
                bad.push(spec);
            }
        }
        bad
    } else if ext == "rs" {
        const ALWAYS_OK: &[&str] = &[
            "crate", "self", "super", "std", "core", "alloc", "test", "proc_macro", "serde_derive",
        ];
        let crates = rs_import_crates(content);
        if crates.is_empty() {
            return Vec::new();
        }
        let deps = cargo_dep_names(&file_dir, workspace_root);
        crates
            .into_iter()
            .filter(|c| {
                !ALWAYS_OK.contains(&c.as_str())
                    && !deps.contains(c)
                    && !workspace_root
                        .join(format!("{}-sidecar", c.replace('_', "-")))
                        .join("Cargo.toml")
                        .is_file()
            })
            .collect()
    } else {
        Vec::new()
    }
}

fn run_cmd(prog: &str, args: &[&str], cwd: &Path) -> Result<(), String> {
    let output = hidden_command(prog)
        .args(args)
        .current_dir(cwd)
        .output()
        .map_err(|e| e.to_string())?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        Err(stderr.chars().take(400).collect())
    } else {
        Ok(())
    }
}

fn run_ts_check(file: &Path, cwd: &Path) -> Result<(), String> {
    let script = r#"
try {
    const ts = require('typescript');
    const fs = require('fs');
    const result = ts.transpileModule(fs.readFileSync(process.argv[2], 'utf8'), {
        compilerOptions: { jsx: 1, reportDiagnostics: true },
        reportDiagnostics: true
    });
    if (result.diagnostics.length > 0) {
        process.exit(1);
    }
} catch (e) {
    process.exit(0);
}
"#;
    let script_path = cwd.join("ts_check.js");
    fs::write(&script_path, script).map_err(|e| e.to_string())?;
    let output = hidden_command("node")
        .arg(&script_path)
        .arg(file)
        .current_dir(cwd)
        .output()
        .map_err(|e| e.to_string())?;
    fs::remove_file(&script_path).map_err(|e| e.to_string())?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        Err(stderr.chars().take(400).collect())
    } else {
        Ok(())
    }
}

/// Extrae los nombres públicos exportados de un archivo TS/JS/Rust.
/// Heurístico a propósito: barato, sin parser, y suficiente para detectar
/// que una reescritura eliminó API existente.
fn public_exports(content: &str) -> Vec<String> {
    use regex::Regex;
    let mut names: Vec<String> = Vec::new();

    // TS/JS: export const|let|var|function|class|interface|type|enum NAME
    let decl = Regex::new(
        r"(?m)^\s*export\s+(?:async\s+)?(?:declare\s+)?(?:const|let|var|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)",
    )
    .expect("value must succeed");
    for cap in decl.captures_iter(content) {
        names.push(cap[1].to_string());
    }

    // TS/JS: export { a, b as c, type T }
    let brace = Regex::new(r"(?m)^\s*export\s*\{([^}]*)\}").expect("Regex::new(r'(?m)^\\s*export\\s*\\{([^}]*)\\}') must succeed");
    for cap in brace.captures_iter(content) {
        for item in cap[1].split(',') {
            let item = item.trim().trim_start_matches("type ").trim();
            if item.is_empty() {
                continue;
            }
            // `x as y` exporta el nombre local x
            let local = item.split(" as ").next().unwrap_or(item).trim();
            if !local.is_empty() && local != "default" {
                names.push(local.to_string());
            }
        }
    }

    // Rust: pub fn/struct/enum/trait/type/const/static/mod NAME
    let rust = Regex::new(
        r#"(?m)^\s*pub\s+(?:async\s+)?(?:unsafe\s+)?(?:extern\s+"C"\s+)?(?:fn|struct|enum|trait|type|const|static|mod)\s+([A-Za-z_][\w]*)"#,
    )
    .expect("value must succeed");
    for cap in rust.captures_iter(content) {
        names.push(cap[1].to_string());
    }

    // Rust: pub use path::NAME
    let pub_use = Regex::new(r"(?m)^\s*pub\s+use\s+[^;]*?::?([A-Za-z_][\w]*)\s*;").expect("Regex::new(r'(?m)^\\s*pub\\s+use\\s+[^;]*?::?([A-Za-z_][\\w]*)\\s must succeed");
    for cap in pub_use.captures_iter(content) {
        names.push(cap[1].to_string());
    }

    names.sort();
    names.dedup();
    names
}

/// Devuelve los exports públicos del contenido viejo que ya no están en
/// el nuevo. `export default` se trata como nombre "default".
fn missing_public_exports(old: &str, new: &str) -> Vec<String> {
    use regex::Regex;
    let mut missing = Vec::new();
    let old_names = public_exports(old);
    let new_names: std::collections::HashSet<String> =
        public_exports(new).into_iter().collect();

    for name in old_names {
        if !new_names.contains(&name) {
            missing.push(name);
        }
    }

    let default_re = Regex::new(r"(?m)^\s*export\s+default\b").expect("Regex::new(r'(?m)^\\s*export\\s+default\\b') must succeed");
    if default_re.is_match(old) && !default_re.is_match(new) {
        missing.push("default".to_string());
    }

    missing
}
#[cfg(test)]
mod tests {
    use super::{missing_public_exports, unresolved_imports_for};
    use std::path::PathBuf;

    /// Fixture: package.json con deps + src/ con archivos reales.
    /// `tag` único por test — corren en paralelo y no deben pisarse.
    fn js_fixture(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "cv-js-{}-{}",
            std::process::id(),
            tag
        ));
        let pkg = dir.join("app");
        std::fs::create_dir_all(pkg.join("src").join("components")).unwrap();
        std::fs::write(
            pkg.join("package.json"),
            r#"{"name":"demo","dependencies":{"react":"^19","zod":"^3"}}"#,
        )
        .unwrap();
        std::fs::write(pkg.join("src").join("util.ts"), "export const x = 1;").unwrap();
        std::fs::write(
            pkg.join("src").join("components").join("Btn.tsx"),
            "export default function Btn(){return null}",
        )
        .unwrap();
        std::fs::create_dir_all(pkg.join("node_modules").join("left-pad")).unwrap();
        dir
    }

    #[test]
    fn js_imports_resolve_real_files_and_deps() {
        let root = js_fixture("ok");
        let ws = root.join("app");
        let content = r#"
            import React from 'react';
            import { z } from 'zod';
            import { x } from './util';
            import Btn from './components/Btn';
            import lp from 'left-pad';
            const dyn = await import('./util.ts');
        "#;
        let bad = unresolved_imports_for("src/page.tsx", content, &ws);
        assert!(bad.is_empty(), "false positives: {bad:?}");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn js_imports_flag_hallucinated() {
        let root = js_fixture("bad");
        let ws = root.join("app");
        let content = r#"
            import React from 'react';
            import Nope from 'totally-fake-package-xyz';
            import Missing from './does/not/exist';
            import Alias from '@/components/Ghost';
        "#;
        let bad = unresolved_imports_for("src/page.tsx", content, &ws);
        assert!(bad.contains(&"totally-fake-package-xyz".to_string()), "{bad:?}");
        assert!(bad.contains(&"./does/not/exist".to_string()), "{bad:?}");
        assert!(bad.contains(&"@/components/Ghost".to_string()), "{bad:?}");
        assert!(!bad.contains(&"react".to_string()), "{bad:?}");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn js_node_builtins_bare_are_allowed() {
        let root = js_fixture("builtins");
        let ws = root.join("app");
        let content = r#"
            import fs from 'fs';
            import path from 'path';
            import { fileURLToPath } from 'url';
            import { readFile } from 'fs/promises';
            import http from 'node:http';
            const os = require('os');
            const zlib = await import('zlib');
        "#;
        let bad = unresolved_imports_for("scripts/tool.mjs", content, &ws);
        assert!(bad.is_empty(), "builtins bare/node: no deben flaggear: {bad:?}");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn js_alias_at_resolves_under_src() {
        let root = js_fixture("alias");
        let ws = root.join("app");
        let content = "import Btn from '@/components/Btn';";
        let bad = unresolved_imports_for("src/page.tsx", content, &ws);
        assert!(bad.is_empty(), "alias @/ debe resolver: {bad:?}");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn rs_imports_check_cargo_deps() {
        let dir = std::env::temp_dir().join(format!("cv-rs-{}", std::process::id()));
        let pkg = dir.join("crate-x");
        std::fs::create_dir_all(pkg.join("src")).unwrap();
        std::fs::write(
            pkg.join("Cargo.toml"),
            "[package]\nname=\"crate-x\"\n[dependencies]\nserde-json=\"1\"\n",
        )
        .unwrap();
        let ws = dir.clone();
        let ok = "use serde_json::Value;\nuse crate::foo::Bar;\nuse std::collections::HashMap;";
        let bad_ok = unresolved_imports_for("crate-x/src/lib.rs", ok, &ws);
        assert!(bad_ok.is_empty(), "{bad_ok:?}");
        let bad = "use nonexistent_crate::Thing;\nuse serde_json::Value;";
        let bad_list = unresolved_imports_for("crate-x/src/lib.rs", bad, &ws);
        assert_eq!(bad_list, vec!["nonexistent_crate".to_string()]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn preserves_ts_exports() {
        let old = "export const casinoAudio = { play() {} };\nexport function init() {}\nexport default CasinoPanel;";
        let new = "export const casinoAudio = { play() {}, stop() {} };\nexport function init() {}\nexport default CasinoPanel;";
        assert!(missing_public_exports(old, new).is_empty());
    }

    #[test]
    fn detects_removed_export() {
        let old = "export const casinoAudio = { play() {} };\nexport function init() {}";
        let new = "export function init() {}";
        let missing = missing_public_exports(old, new);
        assert!(missing.contains(&"casinoAudio".to_string()));
    }

    #[test]
    fn detects_removed_default() {
        let old = "const x = 1;\nexport default x;";
        let new = "const x = 1;";
        assert_eq!(missing_public_exports(old, new), vec!["default".to_string()]);
    }

    #[test]
    fn detects_rust_pub_items() {
        let old = "pub fn handler() {}\npub struct State {}";
        let new = "pub fn handler() {}";
        assert_eq!(missing_public_exports(old, new), vec!["State".to_string()]);
    }

    #[test]
    fn export_list_aliases() {
        let old = "const a = 1; const b = 2;\nexport { a, b as bee };";
        let new = "const a = 1;\nexport { a };";
        let missing = missing_public_exports(old, new);
        assert!(missing.contains(&"b".to_string()));
    }
}
