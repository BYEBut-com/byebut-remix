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

    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors.join(" | "))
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
    .unwrap();
    for cap in decl.captures_iter(content) {
        names.push(cap[1].to_string());
    }

    // TS/JS: export { a, b as c, type T }
    let brace = Regex::new(r"(?m)^\s*export\s*\{([^}]*)\}").unwrap();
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
    .unwrap();
    for cap in rust.captures_iter(content) {
        names.push(cap[1].to_string());
    }

    // Rust: pub use path::NAME
    let pub_use = Regex::new(r"(?m)^\s*pub\s+use\s+[^;]*?::?([A-Za-z_][\w]*)\s*;").unwrap();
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

    let default_re = Regex::new(r"(?m)^\s*export\s+default\b").unwrap();
    if default_re.is_match(old) && !default_re.is_match(new) {
        missing.push("default".to_string());
    }

    missing
}
#[cfg(test)]
mod tests {
    use super::missing_public_exports;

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
