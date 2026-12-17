//! Verifier — compuerta determinista: `cargo check -p <pkg>`.
//!
//! Nada se considera "mejorado" sin compilar. Si el check falla o expira,
//! el caller hace rollback del patch.
//!
//! El crate dueño del archivo se infiere del primer componente del path
//! relativo (rust-autonomous-sidecar → package rust-autonomous-sidecar).

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

/// Mapea un path de archivo → nombre del package Cargo.
/// El dir raíz del crate tiene el mismo nombre que el package en este repo.
pub fn package_for_file(root: &Path, file: &Path) -> Option<String> {
    let rel = file.strip_prefix(root).ok()?;
    let first = rel.components().next()?.as_os_str().to_string_lossy().to_string();
    let manifest = root.join(&first).join("Cargo.toml");
    if manifest.exists() {
        // Leer el `name` real del package (puede diferir del dir).
        if let Ok(toml) = std::fs::read_to_string(&manifest) {
            for line in toml.lines() {
                let t = line.trim();
                if t.starts_with("name") && t.contains('=') {
                    if let Some(v) = t.split('=').nth(1) {
                        let v = v.trim().trim_matches('"').trim_matches('\'');
                        if !v.is_empty() {
                            return Some(v.to_string());
                        }
                    }
                }
            }
        }
        return Some(first);
    }
    None
}

/// Resultado de `cargo check`.
pub struct CheckResult {
    pub ok: bool,
    pub timed_out: bool,
    pub duration_ms: u64,
    pub tail: String, // últimas líneas del output (para diagnóstico)
}

/// Corre `cargo check -p <pkg>` en el workspace root con timeout.
/// `cargo` se resuelve del PATH (o CARGO env).
pub fn cargo_check(root: &Path, pkg: &str, timeout_secs: u64) -> CheckResult {
    let start = Instant::now();
    let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".to_string());

    let mut cmd = Command::new(&cargo);
    cmd.args(["check", "-p", pkg])
        .current_dir(root)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    // En Windows, cargo check puede tardar mucho la primera vez (deps).
    // timeout generoso por defecto; el caller puede ajustarlo.
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            return CheckResult {
                ok: false,
                timed_out: false,
                duration_ms: start.elapsed().as_millis() as u64,
                tail: format!("spawn cargo falló: {e}"),
            };
        }
    };

    // Poll con timeout (no hay wait_timeout estable en std — loop simple).
    let deadline = start + Duration::from_secs(timeout_secs);
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                let duration_ms = start.elapsed().as_millis() as u64;
                // Re-leer output no es trivial con try_wait — usamos
                // spawn + wait con thread separada para output. Simplificación:
                // status es lo que importa; el tail se llena por stderr del
                // proceso si podemos. Para v1: output vacío + exit code.
                let ok = status.success();
                return CheckResult {
                    ok,
                    timed_out: false,
                    duration_ms,
                    tail: if ok {
                        format!("cargo check -p {pkg}: OK en {duration_ms}ms")
                    } else {
                        format!("cargo check -p {pkg}: FAIL (exit {:?})", status.code())
                    },
                };
            }
            Ok(None) => {
                if Instant::now() > deadline {
                    // Timeout — matar el proceso.
                    let _ = child.kill();
                    let _ = child.wait();
                    return CheckResult {
                        ok: false,
                        timed_out: true,
                        duration_ms: start.elapsed().as_millis() as u64,
                        tail: format!("cargo check -p {pkg}: TIMEOUT tras {timeout_secs}s"),
                    };
                }
                std::thread::sleep(Duration::from_millis(500));
            }
            Err(e) => {
                return CheckResult {
                    ok: false,
                    timed_out: false,
                    duration_ms: start.elapsed().as_millis() as u64,
                    tail: format!("wait cargo falló: {e}"),
                };
            }
        }
    }
}

/// Verifica TODOS los packages tocados por un set de archivos.
/// Devuelve (todo_ok, detalle por package).
pub fn verify_files(root: &Path, files: &[PathBuf], timeout_secs: u64) -> (bool, Vec<(String, CheckResult)>) {
    let mut pkgs: Vec<String> = Vec::new();
    for f in files {
        if let Some(p) = package_for_file(root, f) {
            if !pkgs.contains(&p) {
                pkgs.push(p);
            }
        }
    }
    if pkgs.is_empty() {
        return (false, vec![]);
    }
    let mut results = Vec::new();
    let mut all_ok = true;
    for pkg in &pkgs {
        let r = cargo_check(root, pkg, timeout_secs);
        if !r.ok {
            all_ok = false;
        }
        results.push((pkg.clone(), r));
    }
    (all_ok, results)
}
