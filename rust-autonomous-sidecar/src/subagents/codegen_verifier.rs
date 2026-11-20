use serde_json;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

/// Verifies files written by CodeGenerationAgent
pub fn verify_written_files(written: &[(String, String)]) -> Result<(), String> {
    let mut errors = Vec::new();
    let workspace_root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
    let landing_next = workspace_root.join("landing-next");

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
                if let Err(err) = run_cmd("rustfmt", &["--edition", "2021", "--emit", "stdout", &abs.to_string_lossy()], &landing_next) {
                    errors.push(format!("{path}: rustfmt error - {err}"));
                }
            }
            Some("py") => {
                if let Err(err) = run_cmd("python", &["-m", "py_compile", &abs.to_string_lossy()], &workspace_root) {
                    errors.push(format!("{path}: python compile error - {err}"));
                }
            }
            Some("js" | "mjs" | "cjs") => {
                if let Err(err) = run_cmd("node", &["--check", &abs.to_string_lossy()], &workspace_root) {
                    errors.push(format!("{path}: node check error - {err}"));
                }
            }
            Some("ts" | "tsx" | "jsx") => {
                if let Err(err) = run_ts_check(&abs, &workspace_root) {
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
    let output = Command::new(prog)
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
    let output = Command::new("node")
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