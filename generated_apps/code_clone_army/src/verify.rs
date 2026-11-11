//! Compilation verification for generated code variants.
//!
//! Each language has a best-effort checker:
//! - Rust: `rustc --edition 2021 --crate-type lib --emit metadata`
//! - TypeScript: `tsc --noEmit --skipLibCheck`
//! - Python: `python -m py_compile` (tries python / python3 / py)
//!
//! If the toolchain is missing, verification reports `Unavailable` instead of
//! failing — the variant is still written but flagged as unverified.

use crate::Language;
use anyhow::Result;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Clone, PartialEq)]
pub enum Verification {
    /// Code compiles / parses cleanly.
    Passed,
    /// Toolchain ran and reported errors.
    Failed(String),
    /// Toolchain not available on this machine.
    Unavailable(String),
}

impl Verification {}

/// Verify a code snippet for the given language.
/// `work_dir` is a scratch directory where temp files are written.
pub fn verify(language: Language, code: &str, work_dir: &Path) -> Result<Verification> {
    std::fs::create_dir_all(work_dir)?;
    match language {
        Language::Rust => verify_rust(code, work_dir),
        Language::TypeScript => verify_typescript(code, work_dir),
        Language::Python => verify_python(code, work_dir),
        Language::Unknown => Ok(Verification::Unavailable(
            "unknown language".to_string(),
        )),
    }
}

fn run(cmd: &str, args: &[&str]) -> Result<std::process::Output, String> {
    Command::new(cmd)
        .args(args)
        .output()
        .map_err(|e| format!("{} not found: {}", cmd, e))
}

fn verification_from_output(output: &std::process::Output) -> Verification {
    if output.status.success() {
        Verification::Passed
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut msg = stderr.trim().to_string();
        if msg.is_empty() {
            msg = stdout.trim().to_string();
        }
        // Keep the error digest bounded for prompt feedback
        if msg.len() > 3000 {
            msg.truncate(3000);
            msg.push_str("\n... (truncated)");
        }
        Verification::Failed(msg)
    }
}

fn verify_rust(code: &str, work_dir: &Path) -> Result<Verification> {
    let file = work_dir.join("variant.rs");
    std::fs::write(&file, code)?;
    let out = work_dir.join("variant.rmeta");

    let compile = run(
        "rustc",
        &[
            "--edition",
            "2021",
            "--crate-type",
            "lib",
            "--emit",
            "metadata",
            "-o",
            out.to_str().unwrap_or("variant.rmeta"),
            file.to_str().unwrap_or("variant.rs"),
        ],
    );
    let compiled = match compile {
        Ok(output) => verification_from_output(&output),
        Err(e) => return Ok(Verification::Unavailable(e)),
    };
    if compiled != Verification::Passed {
        return Ok(compiled);
    }

    // Semantic check: si el código trae tests (#[test] / #[cfg(test)]),
    // compilamos el harness de test y lo ejecutamos. Un variante que compila
    // pero rompe tests es un Failed — dispara el retry loop con feedback.
    if code.contains("#[test]") || code.contains("#[cfg(test)]") {
        return run_rust_tests(code, work_dir);
    }
    Ok(Verification::Passed)
}

/// Compila `rustc --test` y ejecuta el binario resultante (timeout 120s).
fn run_rust_tests(code: &str, work_dir: &Path) -> Result<Verification> {
    let file = work_dir.join("variant.rs");
    let bin = work_dir.join("variant_test.exe");

    let build = run(
        "rustc",
        &[
            "--edition",
            "2021",
            "--test",
            "-o",
            bin.to_str().unwrap_or("variant_test.exe"),
            file.to_str().unwrap_or("variant.rs"),
        ],
    );
    match build {
        Ok(output) if output.status.success() => {}
        Ok(output) => return Ok(verification_from_output(&output)),
        Err(e) => return Ok(Verification::Unavailable(format!("rustc --test: {}", e))),
    }

    // Ejecutar con timeout manual (std no tiene timeout en Command)
    let mut child = match Command::new(&bin).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).spawn() {
        Ok(c) => c,
        Err(e) => return Ok(Verification::Failed(format!("test binary spawn: {}", e))),
    };
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(120);
    let status = loop {
        match child.try_wait() {
            Ok(Some(s)) => break Some(s),
            Ok(None) if std::time::Instant::now() < deadline => {
                std::thread::sleep(std::time::Duration::from_millis(200));
            }
            _ => {
                let _ = child.kill();
                break None;
            }
        }
    };
    let output = child.wait_with_output().ok();
    let stdout = output
        .as_ref()
        .map(|o| String::from_utf8_lossy(&o.stdout).to_string())
        .unwrap_or_default();
    let stderr = output
        .as_ref()
        .map(|o| String::from_utf8_lossy(&o.stderr).to_string())
        .unwrap_or_default();

    match status {
        None => Ok(Verification::Failed("tests timed out after 120s".to_string())),
        Some(s) if s.success() => Ok(Verification::Passed),
        Some(_) => {
            let mut msg = format!("tests failed:\n{}{}", stdout, stderr);
            if msg.len() > 3000 {
                msg.truncate(3000);
                msg.push_str("\n... (truncated)");
            }
            Ok(Verification::Failed(msg))
        }
    }
}

fn verify_typescript(code: &str, work_dir: &Path) -> Result<Verification> {
    let file = work_dir.join("variant.ts");
    std::fs::write(&file, code)?;

    // Prefer a local/global tsc; fall back to npx (may download typescript).
    let attempts: Vec<Vec<String>> = vec![
        vec![
            "tsc".to_string(),
            "--noEmit".to_string(),
            "--skipLibCheck".to_string(),
            file.to_string_lossy().to_string(),
        ],
        vec![
            "npx".to_string(),
            "--yes".to_string(),
            "tsc".to_string(),
            "--noEmit".to_string(),
            "--skipLibCheck".to_string(),
            file.to_string_lossy().to_string(),
        ],
    ];

    let mut last_err = String::new();
    for args in attempts {
        let arg_refs: Vec<&str> = args.iter().map(|s| s.as_str()).collect();
        match Command::new(&args[0]).args(&arg_refs[1..]).output() {
            Ok(output) => return Ok(verification_from_output(&output)),
            Err(e) => last_err = format!("{} not found: {}", args[0], e),
        }
    }
    Ok(Verification::Unavailable(last_err))
}

fn verify_python(code: &str, work_dir: &Path) -> Result<Verification> {
    let file = work_dir.join("variant.py");
    std::fs::write(&file, code)?;

    for interpreter in ["python", "python3", "py"] {
        let args: Vec<&str> = if interpreter == "py" {
            vec!["-3", "-m", "py_compile"]
        } else {
            vec!["-m", "py_compile"]
        };
        let mut full_args: Vec<String> = args.into_iter().map(String::from).collect();
        full_args.push(file.to_string_lossy().to_string());
        let arg_refs: Vec<&str> = full_args.iter().map(|s| s.as_str()).collect();
        match Command::new(interpreter).args(&arg_refs).output() {
            Ok(output) => return Ok(verification_from_output(&output)),
            Err(_) => continue,
        }
    }
    Ok(Verification::Unavailable(
        "no python interpreter found".to_string(),
    ))
}

/// Scratch dir for verification artifacts, inside the output dir.
pub fn verify_dir(output_dir: &Path) -> PathBuf {
    output_dir.join(".cca_verify")
}
