//! RepoInspectorAgent — inspección determinista del workspace (2026-11-13).
//!
//! Capacidad que faltaba en el swarm: buscar patrones literales o regex en
//! archivos del repo y devolver matches con archivo:línea. La usa el
//! dispatcher de verificación del wiring audit para confirmar si un endpoint
//! o env var existe realmente en el código (vs. falso positivo del análisis
//! estático).
//!
//! Parameters:
//!   pattern      (string, requerido) — texto literal o regex (ver regex_mode)
//!   regex_mode   (bool, default false) — si true, `pattern` se compila como Regex
//!   paths        (array<string>, default ["."]) — dirs/files a inspeccionar
//!   file_glob    (string, default "") — filtro substring sobre la ruta
//!                (ej. ".ts", "server/", ".rs")
//!   max_results  (u64, default 50)
//!   case_sensitive (bool, default true)
//!   require_match (bool, default false) — agrega passed según si hubo matches
//!   context_lines (u64, default 0, clamp 30) — ±N líneas alrededor de cada
//!                match. Devuelve `context` (array "N|texto") por match.
//!   mode         (string, default "grep") — "read" lee rangos de archivos:
//!                files (array<string>, requerido), start_line/end_line
//!                (1-based, default archivo completo), max_chars_per_file
//!                (default 8000). Devuelve { files: [{path, total_lines,
//!                returned_lines, truncated, content}] }.
//!   mode         también "inspect": snapshot factual del workspace
//!                (services/ports de ecosystem.config.cjs, agentes
//!                registrados, última migración, stack, paths dados).
//!                `paths` (array<string>) = paths a chequear existencia.
//!
//! Devuelve { matches: [{file, line, text, context?}], files_scanned, truncated }.

use super::workspace_registry::task_root;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use regex::RegexBuilder;
use serde_json::json;
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

const SKIP_DIRS: &[&str] = &[
    "node_modules", "target", ".git", "_attic", "dist", "build", ".next",
    "coverage", "vendor", "__pycache__", ".turbo", "out", ".vercel",
];

/// Archivos más grandes que esto se saltean en grep/read (bytes).
const MAX_SCAN_FILE_BYTES: u64 = 2 * 1024 * 1024;

/// Tope de archivos recolectados por scan. En monorepo con roots amplios
/// el walk puede devolver decenas de miles de paths aunque los skip-dirs
/// ya podaron lo pesado — sin tope el grep itera todo y el caller espera
/// minutos por un reporte gigante.
const MAX_COLLECTED_FILES: usize = 2_000;

pub struct RepoInspectorAgent;

/// `file_glob` se documenta como substring, pero los callers naturalmente
/// mandan globs ("*.ts", "*.test.ts"). Soportar ambos: si empieza con `*`,
/// se compara como sufijo sobre la extensión; si no, substring como antes.
fn glob_matches(path_slash: &str, glob: &str) -> bool {
    // '**/x' y '*x' → sufijo; '**' solo → matchea todo
    let glob = glob.strip_prefix("**/").unwrap_or(glob);
    if glob == "**" {
        return true;
    }
    if let Some(suffix) = glob.strip_prefix('*') {
        if !suffix.is_empty() {
            return expand_braces(suffix)
                .iter()
                .any(|alt| path_slash.ends_with(alt.as_str()));
        }
    }
    path_slash.contains(glob)
}

/// Expande `{a,b}` en alternativas (un nivel, sin anidamiento). Sin llaves
/// devuelve el input tal cual — compatible con el comportamiento anterior.
fn expand_braces(s: &str) -> Vec<String> {
    if let (Some(open), Some(close)) = (s.find('{'), s.rfind('}')) {
        if close > open + 1 {
            let (pre, post) = (&s[..open], &s[close + 1..]);
            let inner = &s[open + 1..close];
            return inner
                .split(',')
                .map(|alt| format!("{pre}{alt}{post}"))
                .collect();
        }
    }
    vec![s.to_string()]
}

/// Primer puerto declarado en una línea de ecosystem.config.cjs:
/// `*_PORT: '8080'`, `PORT: "3102"` o `--port 3100` en args.
fn extract_first_port(s: &str) -> Option<u16> {
    let grab = |text: &str| -> Option<u16> {
        // número entre comillas o primer run de dígitos
        for token in text.split(|c: char| !(c.is_ascii_digit())) {
            if token.len() >= 4 && token.len() <= 5 {
                if let Ok(p) = token.parse::<u16>() {
                    if (1..=65535).contains(&p) {
                        return Some(p);
                    }
                }
            }
        }
        None
    };
    // Env style: `...PORT...: '8080'` — buscar PORT mayúscula seguida de ':'.
    if let Some(idx) = s.find("PORT") {
        let rest = &s[idx..];
        if let Some(colon) = rest.find(':') {
            if let Some(p) = grab(&rest[colon + 1..]) {
                return Some(p);
            }
        }
    }
    // CLI style: `--port 3100`.
    if let Some(idx) = s.find("--port") {
        return grab(&s[idx + 6..]);
    }
    None
}

fn collect_files(base_root: &Path, roots: &[String], file_glob: &str) -> Vec<PathBuf> {
    let mut files = Vec::new();
    for root in roots {
        if files.len() >= MAX_COLLECTED_FILES {
            break;
        }
        let base = base_root.join(root);
        if base.is_file() {
            files.push(base);
            continue;
        }
        if !base.is_dir() {
            continue;
        }
        for entry in WalkDir::new(&base)
            .into_iter()
            // Poda real de traversal: filter_entry corta la descendencia
            // a directorios skip (node_modules, target, .git…). Antes el
            // filtro se aplicaba solo a archivos al final y WalkDir
            // visitaba cientos de miles de entradas (~15min en monorepo).
            .filter_entry(|e| {
                !(e.file_type().is_dir()
                    && e.file_name()
                        .to_str()
                        .map(|s| SKIP_DIRS.contains(&s))
                        .unwrap_or(false))
            })
            .filter_map(|e| e.ok())
        {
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
            let s = p.to_string_lossy().replace('\\', "/");
            if !file_glob.is_empty() && !glob_matches(&s, file_glob) {
                continue;
            }
            files.push(p.to_path_buf());
            if files.len() >= MAX_COLLECTED_FILES {
                break;
            }
        }
    }
    files
}

#[async_trait]
impl Subagent for RepoInspectorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // mode="read" no requiere pattern — despachar antes del requisito.
        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("grep");
        if mode == "read" {
            return self.execute_read(task, start);
        }
        if mode == "inspect" {
            return self.execute_inspect(task, start);
        }

        let pattern = match task.parameters.get("pattern").and_then(|v| v.as_str()) {
            Some(p) if !p.is_empty() => p.to_string(),
            _ => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    "RepoInspectorAgent requires parameters.pattern".to_string(),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let regex_mode = task
            .parameters
            .get("regex_mode")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let case_sensitive = task
            .parameters
            .get("case_sensitive")
            .and_then(|v| v.as_bool())
            .unwrap_or(true);
        let file_glob = task
            .parameters
            .get("file_glob")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let max_results = task
            .parameters
            .get("max_results")
            .and_then(|v| v.as_u64())
            .unwrap_or(50) as usize;
        let require_match = task
            .parameters
            .get("require_match")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let roots: Vec<String> = task
            .parameters
            .get("paths")
            .and_then(|v| v.as_array())
            .map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect())
            .unwrap_or_else(|| vec![".".to_string()]);

        let context_lines = task
            .parameters
            .get("context_lines")
            .and_then(|v| v.as_u64())
            .unwrap_or(0) as usize;

        // Compilar matcher una sola vez.
        let regex = if regex_mode {
            match RegexBuilder::new(&pattern)
                .case_insensitive(!case_sensitive)
                .build()
            {
                Ok(r) => Some(r),
                Err(e) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        format!("invalid regex: {e}"),
                        start.elapsed().as_millis() as u64,
                    )
                }
            }
        } else {
            None
        };
        let literal = if regex_mode {
            None
        } else if case_sensitive {
            Some(pattern.clone())
        } else {
            Some(pattern.to_lowercase())
        };

        let files = collect_files(&task_root(task), &roots, &file_glob);
        let mut warnings: Vec<String> = Vec::new();
        if files.is_empty() {
            warnings.push(
                "file_glob/paths filtraron todos los archivos — revisá el glob (soporta *.{ts,tsx}) o los paths"
                    .to_string(),
            );
        }
        if !regex_mode && pattern.chars().any(|c| "|()[]+?^$".contains(c)) {
            warnings.push(
                "pattern tiene metacaracteres regex pero regex_mode=false — la búsqueda es literal; usá regex_mode:true para regex"
                    .to_string(),
            );
        }
        let mut matches: Vec<serde_json::Value> = Vec::new();
        let mut truncated = false;

        'outer: for file in &files {
            // Cap de tamaño: un grep no necesita leer lockfiles/bundles
            // de varios MB — se saltean y el scan queda acotado.
            if fs::metadata(file)
                .map(|m| m.len() > MAX_SCAN_FILE_BYTES)
                .unwrap_or(false)
            {
                continue;
            }
            let content = match fs::read_to_string(file) {
                Ok(c) => c,
                Err(_) => continue, // binarios/no-utf8
            };
            let file_str = file.to_string_lossy().replace('\\', "/");
            // Con contexto hace falta indexar líneas; sin contexto se streamea.
            let lines: Option<Vec<&str>> = if context_lines > 0 {
                Some(content.lines().collect())
            } else {
                None
            };
            let total_lines = lines.as_ref().map(|l| l.len()).unwrap_or(0);
            for (idx, line) in content.lines().enumerate() {
                let hit = if let Some(re) = &regex {
                    re.is_match(line)
                } else if let Some(lit) = &literal {
                    if case_sensitive {
                        line.contains(lit)
                    } else {
                        line.to_lowercase().contains(lit)
                    }
                } else {
                    false
                };
                if hit {
                    let mut m = json!({
                        "file": file_str,
                        "line": idx + 1,
                        "text": line.trim().chars().take(200).collect::<String>(),
                    });
                    if let Some(ls) = &lines {
                        let ctx = context_lines.min(30);
                        let lo = idx.saturating_sub(ctx);
                        let hi = (idx + ctx + 1).min(ls.len());
                        let window: Vec<String> = (lo..hi)
                            .map(|i| {
                                format!(
                                    "{}|{}",
                                    i + 1,
                                    ls[i].trim_end().chars().take(200).collect::<String>()
                                )
                            })
                            .collect();
                        m["context"] = json!(window);
                        m["total_lines"] = json!(total_lines);
                    }
                    matches.push(m);
                    if matches.len() >= max_results {
                        truncated = true;
                        break 'outer;
                    }
                }
            }
        }

        let mut result = json!({
            "inspection": "repo_grep",
            "pattern": pattern,
            "regex_mode": regex_mode,
            "files_scanned": files.len(),
            "match_count": matches.len(),
            "truncated": truncated,
            "context_lines": context_lines,
            "warnings": warnings,
            "matches": matches,
        });
        if require_match {
            let matched = result["match_count"].as_u64().unwrap_or(0) > 0;
            result["passed"] = json!(matched);
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "RepoInspectorAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "repo_search".to_string(),
            "code_verification".to_string(),
            "env_var_lookup".to_string(),
            "endpoint_existence_check".to_string(),
            "file_read".to_string(),
            "code_context".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(RepoInspectorAgent)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    async fn execute_match_check(pattern: &str) -> SubagentResult {
        let file = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("src/subagents/repo_inspector_agent.rs")
            .to_string_lossy()
            .to_string();
        let task = Task {
            task_id: "repo-inspector-match-check".to_string(),
            task_type: "repo_inspect".to_string(),
            parameters: HashMap::from([
                ("pattern".to_string(), json!(pattern)),
                ("paths".to_string(), json!([file])),
                ("require_match".to_string(), json!(true)),
            ]),
            context: None,
            required_capability: None,
            agent_name: Some("RepoInspectorAgent".to_string()),
        };
        RepoInspectorAgent.execute(&task).await
    }

    #[tokio::test]
    async fn required_match_emits_positive_verification_signal() {
        let result = execute_match_check("require_match").await;

        assert!(result.success);
        assert_eq!(result.result["passed"], json!(true));
        assert!(result.result["match_count"].as_u64().unwrap_or(0) > 0);
    }

    #[tokio::test]
    async fn required_missing_match_emits_negative_verification_signal() {
        let pattern = ["__BYEBUT_", "PATTERN_THAT_DOES_NOT_EXIST__"].concat();
        let result = execute_match_check(&pattern).await;

        assert!(result.success);
        assert_eq!(result.result["passed"], json!(false));
        assert_eq!(result.result["match_count"], json!(0));
    }
}

impl RepoInspectorAgent {
    /// mode="inspect": snapshot factual determinista del workspace —
    /// servicios/puertos desde ecosystem.config.cjs, cantidad de agentes
    /// desde agent_contracts.rs, última migración, existencia de paths
    /// dados y stack desde package.json/Cargo.toml. Sin LLM: solo fs.
    /// `paths` (array<string>, opcional) → chequeo de existencia por path.
    fn execute_inspect(&self, task: &Task, start: std::time::Instant) -> SubagentResult {
        let root = task_root(task);
        let mut facts = serde_json::Map::new();

        // 1. Existencia de paths pedidos (los que la misión quiere auditar).
        let paths: Vec<String> = task
            .parameters
            .get("paths")
            .and_then(|v| v.as_array())
            .map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect())
            .unwrap_or_default();
        if !paths.is_empty() {
            facts.insert(
                "paths".to_string(),
                json!(paths
                    .iter()
                    .map(|p| {
                        let abs = root.join(p);
                        json!({
                            "path": p,
                            "exists": abs.exists(),
                            "is_dir": abs.is_dir(),
                        })
                    })
                    .collect::<Vec<_>>()),
            );
        }

        // 2. Servicios pm2: name + primer puerto declarado en cada bloque
        //    de ecosystem.config.cjs (env *_PORT o --port N).
        let eco_path = root.join("ecosystem.config.cjs");
        if let Ok(eco) = fs::read_to_string(&eco_path) {
            let mut services = Vec::new();
            let mut current: Option<(String, Option<u16>)> = None;
            for line in eco.lines() {
                let trimmed = line.trim();
                if let Some(rest) = trimmed.strip_prefix("name:") {
                    if let Some(prev) = current.take() {
                        services.push(json!({"name": prev.0, "port": prev.1}));
                    }
                    let name = rest
                        .trim()
                        .trim_matches(|c| c == '\'' || c == '"' || c == ',')
                        .to_string();
                    if !name.is_empty() {
                        current = Some((name, None));
                    }
                    continue;
                }
                if let Some((_, port)) = current.as_mut() {
                    if port.is_none() {
                        // Primer puerto del bloque: `X_PORT: '8080'` o `--port 3100`.
                        if let Some(p) = extract_first_port(trimmed) {
                            *port = Some(p);
                        }
                    }
                }
            }
            if let Some(prev) = current.take() {
                services.push(json!({"name": prev.0, "port": prev.1}));
            }
            facts.insert("services".to_string(), json!(services));
        }

        // 3. Agentes registrados: `agent: "XAgent"` en agent_contracts.rs.
        let contracts = root.join("rust-autonomous-sidecar/src/agent_contracts.rs");
        if let Ok(src) = fs::read_to_string(&contracts) {
            let count = src.matches("agent: \"").count();
            facts.insert("agents_registered".to_string(), json!(count));
        }

        // 4. Última migración aplicada (mayor nombre .sql en supabase/migrations).
        let mig_dir = root.join("supabase/migrations");
        if let Ok(rd) = fs::read_dir(&mig_dir) {
            let latest = rd
                .flatten()
                .filter_map(|e| {
                    let n = e.file_name().to_string_lossy().to_string();
                    n.ends_with(".sql").then_some(n)
                })
                .max();
            facts.insert("latest_migration".to_string(), json!(latest));
        }

        // 5. Stack: package.json (name + deps clave) y Cargo workspace.
        let pkg_path = root.join("package.json");
        if let Ok(pkg) = fs::read_to_string(&pkg_path) {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(&pkg) {
                let dep = |k: &str| {
                    v.pointer(&format!("/dependencies/{k}"))
                        .or_else(|| v.pointer(&format!("/devDependencies/{k}")))
                        .and_then(|x| x.as_str())
                        .map(str::to_string)
                };
                facts.insert(
                    "stack".to_string(),
                    json!({
                        "name": v.get("name").and_then(|x| x.as_str()),
                        "next": dep("next"),
                        "react": dep("react"),
                        "express": dep("express"),
                    }),
                );
            }
        }
        facts.insert(
            "cargo_workspace".to_string(),
            json!(root.join("Cargo.toml").exists()),
        );

        // 6. Runtime: sidecars activos según .local-runtime/subagent-active.json.
        let active_path = root.join(".local-runtime/subagent-active.json");
        if let Ok(raw) = fs::read_to_string(&active_path) {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(&raw) {
                facts.insert("active_sidecars".to_string(), v);
            }
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "inspection": "repo_snapshot",
                "facts": facts,
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    /// mode="read": devuelve rangos de archivos completos para análisis.
    /// paths relativos al workspace root; start_line/end_line 1-based
    /// (default: archivo entero), max_chars_per_file default 8000.
    fn execute_read(&self, task: &Task, start: std::time::Instant) -> SubagentResult {
        let files: Vec<String> = task
            .parameters
            .get("files")
            .and_then(|v| v.as_array())
            .map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect())
            .unwrap_or_default();
        if files.is_empty() {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "RepoInspectorAgent mode=read requires parameters.files (array)".to_string(),
                start.elapsed().as_millis() as u64,
            );
        }
        let start_line = task
            .parameters
            .get("start_line")
            .and_then(|v| v.as_u64())
            .unwrap_or(1)
            .max(1) as usize;
        let end_line = task
            .parameters
            .get("end_line")
            .and_then(|v| v.as_u64())
            .map(|v| v as usize);
        let max_chars = task
            .parameters
            .get("max_chars_per_file")
            .and_then(|v| v.as_u64())
            .unwrap_or(8000) as usize;

        let mut out: Vec<serde_json::Value> = Vec::new();
        let mut warnings: Vec<String> = Vec::new();
        let root = task_root(task);
        for rel in &files {
            // Solo paths relativos dentro del workspace — no leer absoluto ni ..
            let clean = rel.replace('\\', "/");
            if clean.starts_with('/') || clean.contains("..") {
                warnings.push(format!("path rechazado (fuera del workspace): {clean}"));
                continue;
            }
            let path = root.join(&clean);
            if fs::metadata(&path)
                .map(|m| m.len() > MAX_SCAN_FILE_BYTES)
                .unwrap_or(false)
            {
                warnings.push(format!("archivo demasiado grande (>2MB), lectura salteada: {clean}"));
                continue;
            }
            let content = match fs::read_to_string(&path) {
                Ok(c) => c,
                Err(e) => {
                    warnings.push(format!("no se pudo leer {clean}: {e}"));
                    continue;
                }
            };
            let all: Vec<&str> = content.lines().collect();
            let total = all.len();
            let lo = start_line.saturating_sub(1).min(total);
            let hi = end_line
                .unwrap_or(total)
                .min(total)
                .max(lo);
            let mut body = String::new();
            let mut returned = 0usize;
            let mut char_truncated = false;
            for i in lo..hi {
                let numbered = format!("{}|{}\n", i + 1, all[i].trim_end());
                if body.len() + numbered.len() > max_chars {
                    char_truncated = true;
                    break;
                }
                body.push_str(&numbered);
                returned += 1;
            }
            // sha256 del contenido completo — permite al caller declarar
            // `expected_hashes` en PatchAgent/WriteEngine (read-before-write).
            let sha256 = {
                use sha2::Digest;
                format!("{:x}", sha2::Sha256::digest(content.as_bytes()))
            };
            out.push(json!({
                "path": clean,
                "sha256": sha256,
                "total_lines": total,
                "range": [lo + 1, lo + returned],
                "returned_lines": returned,
                "truncated": char_truncated || lo + returned < hi,
                "content": body,
            }));
        }

        let result = json!({
            "inspection": "repo_read",
            "files_read": out.len(),
            "warnings": warnings,
            "files": out,
        });
        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }
}
