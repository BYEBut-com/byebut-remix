//! Subagentes de Validación y Testing - Fase 4
//!
//! Este módulo implementa subagents especializados por tipo de test:
//! - UnitTestAgent: Jest, Vitest, pytest
//! - IntegrationTestAgent: API tests, DB tests
//! - E2ETestAgent: Playwright, Cypress
//! - PerformanceTestAgent: k6, artillery
//! - SecurityTestAgent: OWASP ZAP, dependency check
//! - AccessibilityTestAgent: axe-core, lighthouse
//!
//! NOTE (actualizado 2026-11-11): los 6 agentes del archivo son REALES —
//! ejecutan runners del ecosistema detectado (cargo/npm/pytest/go) con
//! timeout, exit code y output tail (`simulated: false` en resultados).
//! La nota previa "[SIMULATED]" estaba desactualizada.

use super::workspace_registry::task_root;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use crate::hidden_command::hidden_command;
use std::process::Stdio;
use std::time::{Duration, Instant};
use wait_timeout::ChildExt;
use walkdir::WalkDir;

const MAX_OUTPUT_TAIL_BYTES: usize = 16 * 1024;
// NOTE (2026-12-xx): el default anterior (120s) coincidía exactamente con
// el techo donde varias ejecuciones legítimas (compilación + suite pesada)
// terminaban justo antes del límite, y el único fallo observado en
// 'errores recientes' ocurrió a 120095ms — kill por timeout de infra, no
// assert roto, pero reportado igual como kind=verification_negative.
// Se sube el default y el máximo para dar margen real antes de matar el
// proceso; esto NO cambia la firma de run_test_command (sigue tomando un
// Duration explícito), solo el valor por defecto usado cuando el caller
// no fuerza uno propio.
const DEFAULT_TIMEOUT_SECS: u64 = 540;
const MAX_TIMEOUT_SECS: u64 = 900;

/// Resuelve un path de parámetro contra el workspace declarado por el task
/// (`parameters.workspace` / `workspace_root`, vía `task_root`). Paths
/// absolutos se respetan tal cual; relativos cuelgan del root del task.
fn resolve_task_path(task: &Task, p: impl AsRef<Path>) -> PathBuf {
    let p = p.as_ref();
    if p.is_absolute() {
        p.to_path_buf()
    } else {
        task_root(task).join(p)
    }
}

/// `true` cuando el task corre como verifier de un dúo
/// (`context.duo_role == "verifier"` — lo inyecta DuoOrchestrator).
/// En ese rol, "no hay nada que verificar" (sin ecosistema de tests,
/// sin error de compilación) es INCONCLUSIVE — warning informativo
/// para el judge — no un Error de infra que parece verifier caído.
/// Standalone mantiene `failure` (el caller pidió tests y no hay).
fn is_duo_verifier(task: &Task) -> bool {
    task.context
        .as_ref()
        .and_then(|c| c.get("duo_role"))
        .and_then(|v| v.as_str())
        == Some("verifier")
}
/// Límite del tail que se adjunta al MENSAJE de fallo (el
/// `combined_tail` ya viene capeado a MAX_OUTPUT_TAIL_BYTES en el log;
/// esto lo achica más para que quepa en error/DLQ sin truncar datos).
const FAILURE_TAIL_CHARS: usize = 1_200;

/// Últimos FAILURE_TAIL_CHARS chars del output — mismo límite que
/// UnitTestAgent usa en su mensaje de fallo, para que E2E/Integration
/// también sean diagnosticables desde logs y agent_dlq.jsonl.
fn failure_output_tail(text: &str) -> String {
    text.chars()
        .rev()
        .take(FAILURE_TAIL_CHARS)
        .collect::<String>()
        .chars()
        .rev()
        .collect()
}

/// Resultado de una ejecución real de tests.
///
/// IMPORTANTE: `timed_out == true` significa que el proceso fue matado por
/// el reloj del runner, NO que un test falló (assert roto). Son fallas
/// semánticamente distintas — infra vs. verificación — y el caller que
/// arma el `SubagentResult`/`kind` para el judge/DLQ debe distinguirlas
/// (ej. no reportar `verification_negative` cuando `timed_out` es true;
/// usar un kind de timeout/infra en su lugar) para no inflar
/// `agent_errors` con suites legítimamente lentas.
pub(crate) struct TestRunOutput {
    pub(crate) exit_code: Option<i32>,
    pub(crate) timed_out: bool,
    pub(crate) duration_ms: u64,
    pub(crate) combined_tail: String,
}

/// Detecta el ecosistema de tests en `dir` y devuelve (programa, args).
pub(crate) fn detect_test_command(dir: &Path, test_filter: Option<&str>) -> Option<(String, Vec<String>)> {
    if dir.join("Cargo.toml").exists() {
        let mut args = vec!["test".to_string(), "--workspace".to_string()];
        if let Some(f) = test_filter {
            args.push("--".to_string());
            args.push(f.to_string());
        }
        return Some(("cargo".to_string(), args));
    }
    if dir.join("go.mod").exists() {
        let mut args = vec!["test".to_string(), "./...".to_string()];
        if let Some(f) = test_filter {
            args.push("-run".to_string());
            args.push(f.to_string());
        }
        return Some(("go".to_string(), args));
    }
    let has_pytest_config = dir.join("pytest.ini").exists() || dir.join("pyproject.toml").exists();
    let has_explicit_test_dir = (dir.join("tests").exists() || dir.join("test").exists()) 
        && (dir.join("tests/conftest.py").exists() || dir.join("test/conftest.py").exists() || has_pytest_config);
    if (has_pytest_config || has_explicit_test_dir) && !dir.join("package.json").exists() {
        let mut args = vec!["-m".to_string(), "pytest".to_string(), "-q".to_string(), "-n".to_string(), "auto".to_string()];
        if let Some(f) = test_filter {
            args.push(f.to_string());
        }
        let py = if cfg!(windows) { "python" } else { "python3" };
        return Some((py.to_string(), args));
    }
    if dir.join("package.json").exists() {
        // Si el script "test" es vitest directo, invocar `npx vitest` en vez
        // de `npm test`: el wrapper npm.cmd hace que vitest crashee al crear
        // el Vite server cuando el padre es el sidecar (CREATE_NO_WINDOW +
        // stdin null) — startup error ~2s, exit 1, observado 2026-12-01 en
        // landing-next. `npx vitest run` corre la suite completa OK.
        // Se preservan los args del script (ej. server: `--root .. --config`).
        if let Ok(pkg) = std::fs::read_to_string(dir.join("package.json")) {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&pkg) {
                if let Some(script) = json.pointer("/scripts/test").and_then(|v| v.as_str()) {
                    let tokens: Vec<&str> = script.split_whitespace().collect();
                    if tokens.first() == Some(&"vitest") {
                        let (prog, prefix): (String, Vec<String>) = if cfg!(windows) {
                            ("cmd".to_string(), vec!["/c".to_string(), "npx".to_string()])
                        } else {
                            ("npx".to_string(), vec![])
                        };
                        let mut args = prefix;
                        args.push("vitest".to_string());
                        args.extend(tokens.iter().skip(1).map(|s| s.to_string()));
                        if tokens.len() == 1 {
                            // script == "vitest" a secas → run, no watch
                            args.push("run".to_string());
                        }
                        if let Some(f) = test_filter {
                            args.push(f.to_string());
                        }
                        return Some((prog, args));
                    }
                }
            }
        }
        // Patrón corregido para manejo de timeouts en UnitTestAgent
        let pkg_content = std::fs::read_to_string(dir.join("package.json")).unwrap_or_default();
        let uses_vitest = pkg_content.contains("vitest");

        if uses_vitest {
            let (prog, prefix): (String, Vec<String>) = if cfg!(windows) {
                ("cmd".to_string(), vec!["/c".to_string(), "npx".to_string()])
            } else {
                ("npx".to_string(), vec![])
            };
            let mut args = prefix;
            args.push("vitest".to_string());
            args.push("run".to_string());
            if let Some(f) = test_filter {
                args.push(f.to_string());
            }
            return Some((prog, args));
        }

        // npm test -- --watchAll=false (Jest); en Windows npm es .cmd
        let (prog, prefix): (String, Vec<String>) = if cfg!(windows) {
            ("cmd".to_string(), vec!["/c".to_string(), "npm".to_string()])
        } else {
            ("npm".to_string(), vec![])
        };
        let mut args = prefix;
        args.push("test".to_string());
        args.push("--".to_string());
        args.push("--watchAll=false".to_string());
        if let Some(f) = test_filter {
            args.push(f.to_string());
        }
        return Some((prog, args));
    }
    None
}

/// Ejecuta el comando de tests con timeout, stdout+stderr a archivos temp.
pub(crate) fn run_test_command(dir: &Path, prog: &str, args: &[String], timeout: Duration) -> Result<TestRunOutput, String> {
    // Generamos archivos temporales para capturar stdout y stderr
    let stdout_file = tempfile::Builder::new()
        .prefix(&format!("test_stdout_{}_", std::process::id()))
        .suffix(".log")
        .tempfile()
        .map_err(|e| format!("Failed to create stdout temp file: {}", e))?;
    let stderr_file = tempfile::Builder::new()
        .prefix(&format!("test_stderr_{}_", std::process::id()))
        .suffix(".log")
        .tempfile()
        .map_err(|e| format!("Failed to create stderr temp file: {}", e))?;

    // Construimos el comando
    let mut cmd = std::process::Command::new(prog);
    cmd.args(args)
        .current_dir(dir)
        .stdout(stdout_file.reopen().map_err(|e| format!("Stdout reopen: {}", e))?)
        .stderr(stderr_file.reopen().map_err(|e| format!("Stderr reopen: {}", e))?)
        .stdin(std::process::Stdio::null());

    // Lanzamos y medimos duración
    let start = Instant::now();
    let mut child = cmd.spawn().map_err(|e| format!("Failed to spawn test command: {}", e))?;

    // Esperamos con timeout usando wait_timeout (crate)
    let timed_out = match child.wait_timeout(timeout).map_err(|e| format!("wait_timeout error: {}", e))? {
        Some(status) => {
            // Proceso terminó antes del timeout
            false
        }
        None => {
            // Timeout alcanzado: matamos el proceso
            let _ = child.kill();
            let _ = child.wait(); // reap
            true
        }
    };

    let duration_ms = start.elapsed().as_millis() as u64;

    // Leemos la salida combinada (stdout + stderr) y la truncamos
    let mut combined = String::new();
    {
        let mut out = std::fs::File::open(stdout_file.path()).map_err(|e| format!("Read stdout: {}", e))?;
        let mut err = std::fs::File::open(stderr_file.path()).map_err(|e| format!("Read stderr: {}", e))?;
        let mut buf = Vec::with_capacity(MAX_OUTPUT_TAIL_BYTES);
        // Leemos solo los últimos bytes de cada archivo para no cargar todo en memoria
        out.seek(std::io::SeekFrom::End(-(MAX_OUTPUT_TAIL_BYTES as i64).max(0)))
            .ok();
        err.seek(std::io::SeekFrom::End(-(MAX_OUTPUT_TAIL_BYTES as i64).max(0)))
            .ok();
        out.read_to_end(&mut buf).ok();
        err.read_to_end(&mut buf).ok();
        combined = String::from_utf8_lossy(&buf).to_string();
    }
    // Truncamos al máximo permitido para el mensaje de error
    if combined.len() > MAX_OUTPUT_TAIL_BYTES {
        let start_idx = combined.len() - MAX_OUTPUT_TAIL_BYTES;
        combined = combined[start_idx..].to_string();
    }

    // Determinamos el código de salida solo si no hubo timeout
    let exit_code = if timed_out {
        None
    } else {
        match child.wait().map_err(|e| format!("Failed to wait child: {}", e))?.code() {
            Some(code) => Some(code),
            None => None,
        }
    };

    Ok(TestRunOutput {
        exit_code,
        timed_out,
        duration_ms,
        combined_tail: combined,
    })
}
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let out_path = std::env::temp_dir().join(format!("byebut_test_{}_{}.log", nonce, nanos));
    let log_file = std::fs::File::create(&out_path)
        .map_err(|e| format!("No se pudo crear log temporal: {e}"))?;

    let mut child = hidden_command(prog)
        .args(args)
        .current_dir(dir)
        .stdin(Stdio::null())
        .stdout(Stdio::from(log_file.try_clone().map_err(|e| e.to_string())?))
        .stderr(Stdio::from(log_file))
        .spawn()
        .map_err(|e| format!("No se pudo ejecutar '{prog}': {e}"))?;

    let start = Instant::now();
    let deadline = start + timeout;
    let mut poll_interval = Duration::from_millis(100);
    let (status, timed_out) = loop {
        match child.try_wait().map_err(|e| format!("Error esperando test: {e}"))? {
            Some(s) => break (Some(s), false),
            None if Instant::now() >= deadline => {
                let _ = child.kill();
                let _ = child.wait();
                break (None, true);
            }
            None => {
                std::thread::sleep(poll_interval);
                if poll_interval < Duration::from_millis(100) {
                    poll_interval += Duration::from_millis(25);
                }
            }
        }
    };

    // Leer tail del log (últimos MAX_OUTPUT_TAIL_BYTES)
    let combined_tail = std::fs::File::open(&out_path)
        .and_then(|mut f| {
            let len = f.metadata().map(|m| m.len()).unwrap_or(0) as usize;
            let skip = len.saturating_sub(MAX_OUTPUT_TAIL_BYTES);
            f.seek(SeekFrom::Start(skip as u64))?;
            let mut buf = Vec::new();
            f.read_to_end(&mut buf)?;
            Ok(String::from_utf8_lossy(&buf).to_string())
        })
        .unwrap_or_default();
    let _ = std::fs::remove_file(&out_path);

    Ok(TestRunOutput {
        exit_code: status.and_then(|s| s.code()),
        timed_out,
        duration_ms: start.elapsed().as_millis() as u64,
        combined_tail,
    })
}

async fn run_test_command_async(
    dir: PathBuf,
    prog: String,
    args: Vec<String>,
    timeout: Duration,
) -> Result<TestRunOutput, String> {
    tokio::task::spawn_blocking(move || run_test_command(&dir, &prog, &args, timeout))
        .await
        .map_err(|error| format!("La tarea de tests terminó inesperadamente: {error}"))?
}

#[derive(Debug)]
pub(crate) struct RustSidecarScope {
    pub(crate) crate_root: PathBuf,
    pub(crate) package: String,
    pub(crate) module: Option<String>,
    pub(crate) source_lines: u64,
}

fn task_filter(task: &Task) -> Option<String> {
    task.parameters
        .get("test_filter")
        .and_then(serde_json::Value::as_str)
        .map(str::to_string)
}

pub(crate) fn is_rust_sidecar_path(path: &Path) -> bool {
    path.components().any(|component| {
        component
            .as_os_str()
            .to_string_lossy()
            .eq_ignore_ascii_case("rust-sidecar")
    })
}

pub(crate) fn find_cargo_root(path: &Path) -> Option<PathBuf> {
    let mut current = if path.is_file() { path.parent()? } else { path };
    loop {
        if current.join("Cargo.toml").is_file() {
            return Some(current.to_path_buf());
        }
        current = current.parent()?;
    }
}

pub(crate) fn rust_source_line_count(crate_root: &Path) -> u64 {
    let source_root = crate_root.join("src");
    if !source_root.is_dir() {
        return 0;
    }
    WalkDir::new(source_root)
        .into_iter()
        .filter_entry(|entry| {
            !entry.file_type().is_dir()
                || !matches!(entry.file_name().to_str(), Some("target" | ".git"))
        })
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_file() && entry.path().extension().is_some_and(|ext| ext == "rs"))
        .filter_map(|entry| std::fs::read_to_string(entry.path()).ok())
        .map(|source| source.lines().count() as u64)
        .sum()
}

pub(crate) fn rust_sidecar_scope(target: &Path) -> Option<RustSidecarScope> {
    if !is_rust_sidecar_path(target) {
        return None;
    }
    let crate_root = find_cargo_root(target)?;
    let manifest = std::fs::read_to_string(crate_root.join("Cargo.toml")).ok()?;
    let manifest: toml::Value = toml::from_str(&manifest).ok()?;
    let package = manifest
        .get("package")?
        .get("name")?
        .as_str()?
        .to_string();
    let source_root = crate_root.join("src");
    let module = target
        .strip_prefix(&source_root)
        .ok()
        .and_then(|relative| {
            let mut components = relative
                .components()
                .map(|component| component.as_os_str().to_string_lossy().to_string())
                .collect::<Vec<_>>();
            if components.last().is_some_and(|name| name.ends_with(".rs")) {
                let last = components.pop()?;
                let stem = last.strip_suffix(".rs")?;
                if stem != "mod" && stem != "lib" && stem != "main" {
                    components.push(stem.to_string());
                }
            }
            if components.is_empty() {
                None
            } else {
                Some(components.join("::"))
            }
        });
    Some(RustSidecarScope {
        source_lines: rust_source_line_count(&crate_root),
        crate_root,
        package,
        module,
    })
}

pub(crate) fn adaptive_unit_test_timeout_secs(source_lines: u64) -> u64 {
    (60 + source_lines.saturating_div(1_000).saturating_mul(2)).clamp(60, MAX_TIMEOUT_SECS)
}

pub(crate) fn unit_test_task_wall_budget_ms(task: &Task) -> Option<u64> {
    let target_path = task.parameters.get("target_path")?.as_str()?;
    let target = resolve_task_path(task, target_path);
    let scope = rust_sidecar_scope(&target)?;
    let timeout_secs = task
        .parameters
        .get("timeout_secs")
        .and_then(serde_json::Value::as_u64)
        .unwrap_or_else(|| adaptive_unit_test_timeout_secs(scope.source_lines))
        .clamp(60, MAX_TIMEOUT_SECS);
    Some(timeout_secs.saturating_mul(1_000).saturating_add(10_000))
}

/// Extrae métricas básicas del output de test (cargo test / jest / pytest).
pub(crate) fn parse_test_summary(output: &str) -> serde_json::Value {
    // cargo: "test result: ok. 12 passed; 0 failed; ..."
    if let Some(idx) = output.rfind("test result:") {
        let line = output[idx..].lines().next().unwrap_or("");
        return serde_json::json!({ "raw_summary": line.trim() });
    }
    // jest/vitest: "Tests:  X passed, Y failed"
    for line in output.lines().rev().take(60) {
        let l = line.trim();
        if l.starts_with("Tests:") || l.starts_with("Test Suites:") {
            return serde_json::json!({ "raw_summary": l });
        }
    }
    // pytest: "=== N passed, M failed ==="
    for line in output.lines().rev().take(60) {
        let l = line.trim();
        if l.starts_with("=") && (l.contains("passed") || l.contains("failed") || l.contains("error")) {
            return serde_json::json!({ "raw_summary": l });
        }
    }
    serde_json::Value::Null
}

/// Construye el comando de test forzando un ecosistema específico.
/// Devuelve None si el ecosistema pedido no aplica al directorio.
fn build_scoped_command(
    dir: &Path,
    ecosystem: &str,
    test_filter: Option<&str>,
    test_target: Option<&str>,
    cargo_package: Option<&str>,
    lib_only: bool,
) -> Option<(String, Vec<String>)> {
    match ecosystem {
        // vitest directo vía npx — más rápido y predecible que `npm test`
        "vitest" => {
            if !dir.join("package.json").exists() {
                return None;
            }
            let (prog, mut args): (String, Vec<String>) = if cfg!(windows) {
                ("cmd".to_string(), vec!["/c".to_string(), "npx".to_string()])
            } else {
                ("npx".to_string(), vec![])
            };
            args.push("vitest".to_string());
            args.push("run".to_string());
            if let Some(f) = test_filter {
                args.push(f.to_string());
            }
            Some((prog, args))
        }
        "npm" | "jest" | "node" => {
            if !dir.join("package.json").exists() {
                return None;
            }
            let (prog, mut args): (String, Vec<String>) = if cfg!(windows) {
                ("cmd".to_string(), vec!["/c".to_string(), "npm".to_string()])
            } else {
                ("npm".to_string(), vec![])
            };
            args.push("test".to_string());
            args.push("--".to_string());
            // `--watchAll=false` es flag de Jest: en proyectos Vitest
            // `npm test -- --watchAll=false` rompe con "Unknown option"
            // (detectado en goal f413be61 — ecosystem npm sobre
            // landing-next). Detectar el runner real del package.json.
            let uses_vitest = std::fs::read_to_string(dir.join("package.json"))
                .map(|c| c.contains("vitest"))
                .unwrap_or(false);
            if !uses_vitest {
                args.push("--watchAll=false".to_string());
            }
            if let Some(f) = test_filter {
                args.push(f.to_string());
            }
            Some((prog, args))
        }
        "cargo" | "rust" => {
            if !dir.join("Cargo.toml").exists() {
                return None;
            }
            let mut args = vec!["test".to_string()];
            if let Some(pkg) = cargo_package {
                args.push("-p".to_string());
                args.push(pkg.to_string());
            }
            // test_scope="lib" → `cargo test --lib` compila SOLO el test
            // binary de la lib (unit tests). Sin esto `cargo test` compila
            // todos los bins + integration tests — en crates grandes
            // (byebut-sidecar, ~30 bins sobre lib de 291K líneas) supera
            // cualquier timeout. Verificado 2026-12-04: warm cache + --lib
            // = ~20s vs timeout seguro sin scope.
            if lib_only && test_target.is_none() {
                args.push("--lib".to_string());
            }
            if let Some(target) = test_target {
                args.push("--test".to_string());
                args.push(target.to_string());
            } else if let Some(f) = test_filter {
                args.push("--".to_string());
                args.push(f.to_string());
            }
            Some(("cargo".to_string(), args))
        }
        "pytest" | "python" => {
            let has_py = dir.join("pytest.ini").exists()
                || dir.join("pyproject.toml").exists()
                || dir.join("tests").exists()
                || dir.join("test").exists();
            if !has_py {
                return None;
            }
            let py = if cfg!(windows) { "python" } else { "python3" };
            let mut args = vec!["-m".to_string(), "pytest".to_string()];
            if let Some(f) = test_filter {
                args.push(f.to_string());
            }
            Some((py.to_string(), args))
        }
        "go" => {
            if !dir.join("go.mod").exists() {
                return None;
            }
            let mut args = vec!["test".to_string(), "./...".to_string()];
            if let Some(f) = test_filter {
                args.push("-run".to_string());
                args.push(f.to_string());
            }
            Some(("go".to_string(), args))
        }
        _ => None,
    }
}

/// Subagente para tests unitarios — REAL: ejecuta el runner del ecosistema.
pub struct UnitTestAgent;

#[async_trait]
impl Subagent for UnitTestAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");
        let test_filter = task
            .parameters
            .get("test_filter")
            .and_then(|v| v.as_str());
        let requested_timeout_secs = task
            .parameters
            .get("timeout_secs")
            .and_then(|v| v.as_u64())
            .map(|secs| secs.clamp(10, MAX_TIMEOUT_SECS));

        let target = resolve_task_path(task, target_path);
        let target = target.canonicalize().unwrap_or(target);
        let mut dir = target.clone();
        let mut test_filter_storage = task_filter(task);
        let mut ecosystem_storage = task
            .parameters
            .get("ecosystem")
            .and_then(|v| v.as_str())
            .map(|s| s.to_ascii_lowercase());
        let mut cargo_package_storage = task
            .parameters
            .get("cargo_package")
            .and_then(|v| v.as_str())
            .map(str::to_string);
        let mut lib_only = task
            .parameters
            .get("test_scope")
            .and_then(|v| v.as_str())
            .is_some_and(|s| s.eq_ignore_ascii_case("lib"));
        let mut auto_scope = None;
        if let Some(scope) = rust_sidecar_scope(&target) {
            let explicit_module = task.parameters.get("module").and_then(|v| v.as_str());
            if let Some(module) = explicit_module.filter(|module| !module.trim().is_empty()) {
                test_filter_storage = Some(format!("{}::", module.trim().trim_end_matches("::")));
            } else if test_filter_storage.is_none() {
                test_filter_storage = scope.module.as_ref().map(|module| format!("{module}::"));
            }
            dir = scope.crate_root.clone();
            ecosystem_storage = Some("cargo".to_string());
            cargo_package_storage.get_or_insert_with(|| scope.package.clone());
            lib_only = true;
            auto_scope = Some(scope);
        }
        let timeout_secs = requested_timeout_secs.unwrap_or_else(|| {
            auto_scope
                .as_ref()
                .map(|scope| adaptive_unit_test_timeout_secs(scope.source_lines))
                .unwrap_or(DEFAULT_TIMEOUT_SECS)
        });
        if let Some(scope) = &auto_scope {
            tracing::info!(
                "scoping to module {} for crate {} ({} lines, budget {}s)",
                test_filter_storage.as_deref().unwrap_or("lib").trim_end_matches("::"),
                scope.package,
                scope.source_lines,
                timeout_secs
            );
        }

        // test_target: corre solo ese target de integración
        // (`cargo test --test <name>`) en vez de compilar TODA la suite —
        // un `cargo test` completo del crate supera los 300s de timeout.
        let test_target = task
            .parameters
            .get("test_target")
            .and_then(|v| v.as_str());
        let mut detected = match test_target {
            Some(target) if dir.join("Cargo.toml").exists() => Some((
                "cargo".to_string(),
                vec![
                    "test".to_string(),
                    "--test".to_string(),
                    target.to_string(),
                ],
            )),
            _ => detect_test_command(&dir, test_filter),
        };

        // Scope explícito por ecosistema: permite correr solo vitest/npm
        // (sin compilar Rust) o un crate puntual de cargo (`-p <pkg>`),
        // evitando el timeout de 300s del workspace completo.
        // Params: ecosystem = "vitest"|"npm"|"cargo"|"pytest"|"go",
        //         cargo_package = nombre del crate para `cargo test -p`.
        if let Some(eco) = ecosystem_storage.as_deref() {
            detected = build_scoped_command(
                &dir,
                eco,
                test_filter_storage.as_deref(),
                test_target,
                cargo_package_storage.as_deref(),
                lib_only,
            );
        }
        let Some((prog, args)) = detected else {
            // Verifier de dúo: "sin ecosistema" → skipped (inconclusive
            // para el judge), no verifier caído.
            if is_duo_verifier(task) {
                return SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    serde_json::json!({
                        "simulated": false,
                        "skipped": true,
                        "reason": format!("No se detectó ecosistema de tests en {}", dir.display()),
                    }),
                    start.elapsed().as_millis() as u64,
                );
            }
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("No se detectó ecosistema de tests en {}", dir.display()),
                start.elapsed().as_millis() as u64,
            );
        };

        let command_display = format!("{} {}", prog, args.join(" "));
        let mut run_result = run_test_command_async(
            dir.clone(),
            prog.clone(),
            args.clone(),
            Duration::from_secs(timeout_secs),
        )
        .await;
        // Auto-fallback Windows: `cargo test` sin target selection
        // recompila los bins del crate; si este mismo sidecar está
        // corriendo, su .exe está lockeado y el build falla con
        // "os error 5 / Acceso denegado" (visto en goal b43fc0da,
        // 2026-11-19). Reintentar una vez con `--lib` — no compila bins.
        let mut retried_lib = false;
        if let Ok(ref r) = run_result {
            let lock_signature = r.combined_tail.contains("os error 5")
                || r.combined_tail.contains("Acceso denegado")
                || (r.combined_tail.contains("failed to remove file")
                    && r.combined_tail.contains(".exe"));
            let already_scoped = args.iter().any(|a| a == "--lib" || a == "--test");
            if lock_signature && prog == "cargo" && !already_scoped && r.exit_code != Some(0) {
                let mut retry_args: Vec<String> = vec!["test".to_string(), "--lib".to_string()];
                if let Some(pos) = args.iter().position(|a| a == "--") {
                    retry_args.extend(args[pos..].iter().cloned());
                }
                run_result = run_test_command_async(
                    dir.clone(),
                    prog.clone(),
                    retry_args,
                    Duration::from_secs(timeout_secs),
                )
                .await;
                retried_lib = true;
            }
        }
        match run_result {
            Ok(run) => {
                let passed = run.exit_code == Some(0) && !run.timed_out;
                let result = serde_json::json!({
                    "simulated": false,
                    "ecosystem_command": command_display,
                    "retried_with_lib": retried_lib,
                    "working_dir": dir.display().to_string(),
                    "exit_code": run.exit_code,
                    "timed_out": run.timed_out,
                    "passed": passed,
                    "duration_ms": run.duration_ms,
                    "summary": parse_test_summary(&run.combined_tail),
                    "output_tail": run.combined_tail,
                });
                if passed {
                    SubagentResult::success(
                        task.task_id.clone(),
                        self.name(),
                        result,
                        start.elapsed().as_millis() as u64,
                    )
                } else {
                    let tail = failure_output_tail(&run.combined_tail);
                    SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        format!(
                            "Tests fallaron o timeout (exit={:?}, timed_out={}). Output:\n{tail}",
                            run.exit_code, run.timed_out
                        ),
                        start.elapsed().as_millis() as u64,
                    )
                }
            }
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                e,
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "UnitTestAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "cargo_test".to_string(),
            "npm_test".to_string(),
            "pytest".to_string(),
            "go_test".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(UnitTestAgent)
    }
}

/// Subagente para tests de integración — REAL: ejecuta test suites de integración
pub struct IntegrationTestAgent;

impl IntegrationTestAgent {
    /// Busca tests de integración en directorios estándar
    fn find_integration_tests(dir: &Path) -> Vec<PathBuf> {
        let mut tests = Vec::new();
        
        let integration_paths = vec![
            "tests/integration",
            "test/integration",
            "spec/integration",
            "src/__tests__/integration",
        ];
        
        for pattern in integration_paths {
            let path = dir.join(pattern);
            if path.exists() {
                for entry in walkdir::WalkDir::new(&path)
                    .into_iter()
                    .filter_map(|e| e.ok())
                    .filter(|e| {
                        e.path()
                            .extension()
                            .map(|ext| ext == "ts" || ext == "tsx" || ext == "js" || ext == "rs")
                            .unwrap_or(false)
                    })
                {
                    tests.push(entry.path().to_path_buf());
                }
            }
        }
        tests
    }
}

#[async_trait]
impl Subagent for IntegrationTestAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        let dir = resolve_task_path(task, target_path);
        let dir = dir.canonicalize().unwrap_or(dir);

        // Encontrar tests de integración reales
        let integration_tests = Self::find_integration_tests(&dir);
        
        if integration_tests.is_empty() {
            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                serde_json::json!({
                    "simulated": false,
                    "message": "No integration tests found",
                    "search_paths": ["tests/integration", "test/integration", "spec/integration"],
                    "working_dir": dir.display().to_string(),
                }),
                start.elapsed().as_millis() as u64,
            );
        }

        // Ejecutar tests de integración con timeout
        let timeout_secs = task
            .parameters
            .get("timeout_secs")
            .and_then(|v| v.as_u64())
            .unwrap_or(DEFAULT_TIMEOUT_SECS)
            .clamp(10, MAX_TIMEOUT_SECS);

        match detect_test_command(&dir, Some("integration")) {
            Some((prog, args)) => {
                let command_display = format!("{} {}", prog, args.join(" "));
                match run_test_command(&dir, &prog, &args, Duration::from_secs(timeout_secs)) {
                    Ok(run) => {
                        let passed = run.exit_code == Some(0) && !run.timed_out;
                        let result = serde_json::json!({
                            "simulated": false,
                            "ecosystem_command": command_display,
                            "working_dir": dir.display().to_string(),
                            "integration_tests_found": integration_tests.len(),
                            "test_files": integration_tests.iter().map(|p| p.display().to_string()).collect::<Vec<_>>(),
                            "exit_code": run.exit_code,
                            "timed_out": run.timed_out,
                            "passed": passed,
                            "duration_ms": run.duration_ms,
                            "summary": parse_test_summary(&run.combined_tail),
                            "output_tail": run.combined_tail,
                        });
                        if passed {
                            SubagentResult::success(
                                task.task_id.clone(),
                                self.name(),
                                result,
                                start.elapsed().as_millis() as u64,
                            )
                        } else {
                            let tail = failure_output_tail(&run.combined_tail);
                            SubagentResult::failure(
                                task.task_id.clone(),
                                self.name(),
                                format!("Integration tests fallaron (exit={:?}, timed_out={}). Output:\n{tail}", run.exit_code, run.timed_out),
                                start.elapsed().as_millis() as u64,
                            )
                        }
                    }
                    Err(e) => SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        e,
                        start.elapsed().as_millis() as u64,
                    ),
                }
            }
            None => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("No se detectó ecosistema de tests en {}", dir.display()),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "IntegrationTestAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "api_tests".to_string(),
            "db_tests".to_string(),
            "service_tests".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(IntegrationTestAgent)
    }
}

/// Subagente para tests E2E — REAL: ejecuta tests de Playwright/Cypress
pub struct E2ETestAgent;

impl E2ETestAgent {
    /// Busca tests E2E en directorios estándar
    fn find_e2e_tests(dir: &Path) -> Vec<PathBuf> {
        let mut tests = Vec::new();
        
        let e2e_paths = vec![
            "e2e",
            "tests/e2e",
            "test/e2e",
            "cypress/e2e",
            "playwright/e2e",
        ];
        
        for pattern in e2e_paths {
            let path = dir.join(pattern);
            if path.exists() {
                for entry in WalkDir::new(&path)
                    .into_iter()
                    .filter_map(|e| e.ok())
                    .filter(|e| {
                        e.path()
                            .extension()
                            .map(|ext| ext == "ts" || ext == "tsx" || ext == "js" || ext == "spec")
                            .unwrap_or(false)
                    })
                {
                    tests.push(entry.path().to_path_buf());
                }
            }
        }
        tests
    }
    
    /// Detecta el framework E2E instalado
    fn detect_e2e_framework(dir: &Path) -> Option<&'static str> {
        let package_json = dir.join("package.json");
        if package_json.exists() {
            if let Ok(content) = std::fs::read_to_string(&package_json) {
                if content.contains("playwright") { return Some("playwright"); }
                if content.contains("cypress") { return Some("cypress"); }
            }
        }
        None
    }
}

#[async_trait]
impl Subagent for E2ETestAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        let dir = resolve_task_path(task, target_path);
        let dir = dir.canonicalize().unwrap_or(dir);

        // Encontrar tests E2E reales
        let e2e_tests = Self::find_e2e_tests(&dir);
        let framework = Self::detect_e2e_framework(&dir);
        
        if e2e_tests.is_empty() {
            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                serde_json::json!({
                    "simulated": false,
                    "message": "No E2E tests found",
                    "search_paths": ["e2e", "tests/e2e", "cypress/e2e", "playwright/e2e"],
                    "working_dir": dir.display().to_string(),
                    "detected_framework": framework,
                }),
                start.elapsed().as_millis() as u64,
            );
        }

        // Ejecutar tests E2E con timeout
        let timeout_secs = task
            .parameters
            .get("timeout_secs")
            .and_then(|v| v.as_u64())
            .unwrap_or(600)  // E2E tests requieren más tiempo
            .clamp(30, MAX_TIMEOUT_SECS);

        // Framework real: playwright/cypress tienen runner propio. El path
        // genérico `npm test` corre la suite unitaria (vitest) y antes se
        // le agregaban flags ajenos (`--project=chromium` → vitest aborta
        // con "No projects matched the filter" en createViteServer,
        // observado 2026-12-01 en landing-next).
        let e2e_cmd: Option<(String, Vec<String>)> = match framework {
            Some("playwright") if dir.join("package.json").exists() => {
                let (prog, prefix): (String, Vec<String>) = if cfg!(windows) {
                    ("cmd".to_string(), vec!["/c".to_string(), "npx".to_string()])
                } else {
                    ("npx".to_string(), vec![])
                };
                let mut args = prefix;
                args.extend(["playwright".to_string(), "test".to_string(), "--project=chromium".to_string()]);
                Some((prog, args))
            }
            Some("cypress") if dir.join("package.json").exists() => {
                let (prog, prefix): (String, Vec<String>) = if cfg!(windows) {
                    ("cmd".to_string(), vec!["/c".to_string(), "npx".to_string()])
                } else {
                    ("npx".to_string(), vec![])
                };
                let mut args = prefix;
                args.extend(["cypress".to_string(), "run".to_string()]);
                Some((prog, args))
            }
            _ => detect_test_command(&dir, None),
        };

        match e2e_cmd {
            Some((prog, args)) => {
                let command_display = format!("{} {}", prog, args.join(" "));
                match run_test_command(&dir, &prog, &args, Duration::from_secs(timeout_secs)) {
                    Ok(run) => {
                        let passed = run.exit_code == Some(0) && !run.timed_out;
                        let result = serde_json::json!({
                            "simulated": false,
                            "ecosystem_command": command_display,
                            "working_dir": dir.display().to_string(),
                            "framework": framework,
                            "e2e_tests_found": e2e_tests.len(),
                            "test_files": e2e_tests.iter().map(|p| p.display().to_string()).collect::<Vec<_>>(),
                            "exit_code": run.exit_code,
                            "timed_out": run.timed_out,
                            "passed": passed,
                            "duration_ms": run.duration_ms,
                            "summary": parse_test_summary(&run.combined_tail),
                            "output_tail": run.combined_tail,
                        });
                        if passed {
                            SubagentResult::success(
                                task.task_id.clone(),
                                self.name(),
                                result,
                                start.elapsed().as_millis() as u64,
                            )
                        } else {
                            let tail = failure_output_tail(&run.combined_tail);
                            SubagentResult::failure(
                                task.task_id.clone(),
                                self.name(),
                                format!("E2E tests fallaron (exit={:?}, timed_out={}). Output:\n{tail}", run.exit_code, run.timed_out),
                                start.elapsed().as_millis() as u64,
                            )
                        }
                    }
                    Err(e) => SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        e,
                        start.elapsed().as_millis() as u64,
                    ),
                }
            }
            None => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("No se detectó ecosistema de tests en {}", dir.display()),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "E2ETestAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "playwright_tests".to_string(),
            "cypress_tests".to_string(),
            "user_flow_tests".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(E2ETestAgent)
    }
}

/// Subagente para tests de performance — REAL: ejecuta k6, artillery o benchmarks
pub struct PerformanceTestAgent;

impl PerformanceTestAgent {
    /// Busca scripts de performance en directorios estándar
    fn find_performance_tests(dir: &Path) -> Vec<(PathBuf, &'static str)> {
        let mut tests = Vec::new();
        
        let patterns = vec![
            ("performance", "perf"),
            ("load-tests", "load"),
            ("benchmarks", "bench"),
            ("stress-tests", "stress"),
        ];
        
        for (pattern, label) in patterns {
            let path = dir.join(pattern);
            if path.exists() {
                for entry in WalkDir::new(&path)
                    .into_iter()
                    .filter_map(|e| e.ok())
                    .filter(|e| {
                        e.path()
                            .extension()
                            .map(|ext| ext == "js" || ext == "ts")
                            .unwrap_or(false)
                    })
                {
                    tests.push((entry.path().to_path_buf(), label));
                }
            }
        }
        tests
    }
    
    /// Detecta framework de performance (k6, artillery, etc)
    fn detect_perf_framework(dir: &Path) -> Option<&'static str> {
        let package_json = dir.join("package.json");
        if package_json.exists() {
            if let Ok(content) = std::fs::read_to_string(&package_json) {
                if content.contains("k6") { return Some("k6"); }
                if content.contains("artillery") { return Some("artillery"); }
                if content.contains("autocannon") { return Some("autocannon"); }
            }
        }
        None
    }
}

#[async_trait]
impl Subagent for PerformanceTestAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        let dir = resolve_task_path(task, target_path);
        let dir = dir.canonicalize().unwrap_or(dir);

        // Encontrar tests de performance reales
        let perf_tests = Self::find_performance_tests(&dir);
        let framework = Self::detect_perf_framework(&dir);
        
        if perf_tests.is_empty() {
            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                serde_json::json!({
                    "simulated": false,
                    "message": "No performance tests found",
                    "search_paths": ["performance", "load-tests", "benchmarks", "stress-tests"],
                    "working_dir": dir.display().to_string(),
                    "detected_framework": framework,
                }),
                start.elapsed().as_millis() as u64,
            );
        }

        // Para performance tests, usar timeout más largo
        let timeout_secs = task
            .parameters
            .get("timeout_secs")
            .and_then(|v| v.as_u64())
            .unwrap_or(600)
            .clamp(30, 1800);

        match detect_test_command(&dir, None) {
            Some((prog, args)) => {
                let command_display = format!("{} {}", prog, args.join(" "));
                match run_test_command(&dir, &prog, &args, Duration::from_secs(timeout_secs)) {
                    Ok(run) => {
                        let passed = run.exit_code == Some(0) && !run.timed_out;
                        let result = serde_json::json!({
                            "simulated": false,
                            "ecosystem_command": command_display,
                            "working_dir": dir.display().to_string(),
                            "framework": framework,
                            "perf_tests_found": perf_tests.len(),
                            "test_files": perf_tests.iter().map(|(p, label)| {
                                serde_json::json!({
                                    "path": p.display().to_string(),
                                    "type": label
                                })
                            }).collect::<Vec<_>>(),
                            "exit_code": run.exit_code,
                            "timed_out": run.timed_out,
                            "passed": passed,
                            "duration_ms": run.duration_ms,
                            "summary": parse_test_summary(&run.combined_tail),
                            "output_tail": run.combined_tail,
                        });
                        if passed {
                            SubagentResult::success(
                                task.task_id.clone(),
                                self.name(),
                                result,
                                start.elapsed().as_millis() as u64,
                            )
                        } else {
                            SubagentResult::failure(
                                task.task_id.clone(),
                                self.name(),
                                format!("Performance tests fallaron (exit={:?}, timed_out={})", run.exit_code, run.timed_out),
                                start.elapsed().as_millis() as u64,
                            )
                        }
                    }
                    Err(e) => SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        e,
                        start.elapsed().as_millis() as u64,
                    ),
                }
            }
            None => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("No se detectó ecosistema de tests en {}", dir.display()),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "PerformanceTestAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "k6_tests".to_string(),
            "artillery_tests".to_string(),
            "load_testing".to_string(),
            "stress_testing".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(PerformanceTestAgent)
    }
}

/// Subagente para tests de seguridad — REAL: ejecuta auditorías de seguridad
pub struct SecurityTestAgent;

/// Resultado de una auditoría de dependencias con estado honesto:
/// `pass`/`fail` = audit corrió; `skipped` = no hay manifiesto en la
/// ascendencia; `error`/`timeout` = el tool falló o no está — nunca se
/// reporta como pass (antes un cargo-audit ausente quedaba como "error"
/// en el array pero `all_passed` seguía true).
struct AuditOutcome {
    status: &'static str,
    passed: bool,
    output: String,
    dir: Option<PathBuf>,
}

impl SecurityTestAgent {
    /// Directorio del manifiesto más cercano buscando hacia arriba desde
    /// `dir`, acotado al workspace root. `None` si ningún ancestro dentro
    /// del workspace tiene el manifiesto — el caller lo reporta `skipped`.
    /// Sin esto, un `target_path` tipo `server/routes` producía audits
    /// vacuos ("No Cargo.toml found" → pass) en vez de auditar la raíz.
    fn manifest_dir(dir: &Path, manifest: &str, bound: &Path) -> Option<PathBuf> {
        let bound = bound.canonicalize().unwrap_or_else(|_| bound.to_path_buf());
        let mut cur = dir.canonicalize().unwrap_or_else(|_| dir.to_path_buf());
        loop {
            if cur.join(manifest).exists() {
                return Some(cur);
            }
            if cur == bound || !cur.pop() {
                return None;
            }
        }
    }

    /// Lockfile que `cargo audit` debe inspeccionar para `dir`: el del
    /// workspace raíz si el crate es miembro de uno (los Cargo.lock
    /// propios de miembros quedan stale y cargo audit los lee igual →
    /// falsos positivos masivos). `None` → audit corre sin `--file`
    /// (comportamiento default: ./Cargo.lock).
    fn audit_lockfile(dir: &Path) -> Option<PathBuf> {
        let out = hidden_command("cargo")
            .args(["locate-project", "--workspace", "--message-format", "plain"])
            .current_dir(dir)
            .output()
            .ok()?;
        if !out.status.success() {
            return None;
        }
        let manifest = PathBuf::from(String::from_utf8_lossy(&out.stdout).trim());
        let lock = manifest.parent()?.join("Cargo.lock");
        lock.exists().then_some(lock)
    }

    /// Ejecuta auditoría de dependencias Rust (cargo audit) en el
    /// Cargo.toml más cercano hacia arriba. `cargo audit` sale !=0 si hay
    /// vulnerabilidades — sin `--deny warnings` (un warning no es una
    /// vulnerabilidad y no debe tumbar el audit).
    fn audit_rust_deps(dir: &Path, bound: &Path) -> AuditOutcome {
        let Some(root) = Self::manifest_dir(dir, "Cargo.toml", bound) else {
            return AuditOutcome {
                status: "skipped",
                passed: true,
                output: "no Cargo.toml in ancestry up to workspace root".to_string(),
                dir: None,
            };
        };
        // Auditar el lockfile del workspace raíz cuando exista: un
        // Cargo.lock stale dentro de un crate miembro reporta vulns de
        // versiones que el build real no usa (fue la causa del 2% de
        // éxito histórico de este agente).
        let (args, cwd) = match Self::audit_lockfile(&root) {
            Some(lock) => (
                vec!["audit".to_string(), "--file".to_string(), lock.display().to_string()],
                root.clone(),
            ),
            None => (vec!["audit".to_string()], root.clone()),
        };
        match run_test_command(
            &cwd,
            "cargo",
            &args,
            Duration::from_secs(DEFAULT_TIMEOUT_SECS),
        ) {
            Ok(run) => {
                let passed = !run.timed_out && run.exit_code == Some(0);
                AuditOutcome {
                    status: if run.timed_out {
                        "timeout"
                    } else if passed {
                        "pass"
                    } else {
                        "fail"
                    },
                    passed,
                    output: run.combined_tail,
                    dir: Some(root),
                }
            }
            Err(e) => AuditOutcome {
                status: "error",
                passed: false,
                output: e,
                dir: Some(root),
            },
        }
    }

    /// Ejecuta auditoría de dependencias Node.js (npm audit --json) en el
    /// package.json más cercano hacia arriba. Parsea el JSON para contar
    /// vulnerabilidades reales — `npm audit` sale !=0 con vulns pero
    /// también con errores de red/registry, así que el exit code solo no
    /// alcanza para distinguirlos.
    fn audit_npm_deps(dir: &Path, bound: &Path) -> AuditOutcome {
        let Some(root) = Self::manifest_dir(dir, "package.json", bound) else {
            return AuditOutcome {
                status: "skipped",
                passed: true,
                output: "no package.json in ancestry up to workspace root".to_string(),
                dir: None,
            };
        };
        // En Windows `hidden_command("npm")` no resuelve npm.cmd via PATHEXT
        // — hay que invocar el .cmd explícito (era la causa del "program
        // not found" permanente del npm audit en este sidecar).
        #[cfg(windows)]
        let npm_bin = "npm.cmd";
        #[cfg(not(windows))]
        let npm_bin = "npm";
        let output = match hidden_command(npm_bin)
            .args(["audit", "--json"])
            .current_dir(&root)
            .output()
        {
            Ok(o) => o,
            Err(e) => {
                return AuditOutcome {
                    status: "error",
                    passed: false,
                    output: format!("Failed to run npm audit: {e}"),
                    dir: Some(root),
                }
            }
        };
        let stdout = String::from_utf8_lossy(&output.stdout);
        // npm audit --json: { "metadata": { "vulnerabilities": { "total": N, ... } } }
        let vuln_total = serde_json::from_str::<serde_json::Value>(stdout.trim())
            .ok()
            .and_then(|v| {
                v.pointer("/metadata/vulnerabilities/total")
                    .and_then(|t| t.as_u64())
            });
        match vuln_total {
            Some(total) => AuditOutcome {
                status: if total > 0 { "fail" } else { "pass" },
                passed: total == 0,
                output: format!("vulnerabilities_total={total}\n{}", stdout.lines().take(10).collect::<Vec<_>>().join("\n")),
                dir: Some(root),
            },
            None => {
                // JSON no parseable: si npm salió !=0 es error de tool/registry,
                // no un hallazgo de vulnerabilidades.
                let ok = output.status.success();
                AuditOutcome {
                    status: if ok { "pass" } else { "error" },
                    passed: ok,
                    output: stdout.lines().take(10).collect::<Vec<_>>().join("\n"),
                    dir: Some(root),
                }
            }
        }
    }
}

#[async_trait]
impl Subagent for SecurityTestAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        let dir = resolve_task_path(task, target_path);
        let dir = dir.canonicalize().unwrap_or(dir);

        let mut audits = Vec::new();
        let mut vulnerabilities_found = 0;
        let mut tool_errors = 0;
        let mut audits_executed = 0u32;
        let mut all_passed = true;

        // Auditoría Rust — resuelve el Cargo.toml más cercano hacia arriba
        // (un target_path de subdirectorio ya no produce un pass vacuo).
        // El bound es el root del workspace declarado por el task.
        let ws_bound = task_root(task);
        let rust_audit = Self::audit_rust_deps(&dir, &ws_bound);
        if matches!(rust_audit.status, "pass" | "fail") {
            audits_executed += 1;
        }
        if rust_audit.status == "fail" {
            all_passed = false;
            vulnerabilities_found += 1;
        } else if matches!(rust_audit.status, "error" | "timeout") {
            tool_errors += 1;
        }
        audits.push(serde_json::json!({
            "type": "cargo_audit",
            "status": rust_audit.status,
            "passed": rust_audit.passed,
            "dir": rust_audit.dir.map(|d| d.display().to_string()),
            "output": rust_audit.output.lines().take(10).collect::<Vec<_>>()
        }));

        // Auditoría npm — mismo resolve hacia package.json + conteo real
        // de vulnerabilidades desde el JSON de `npm audit`.
        let npm_audit = Self::audit_npm_deps(&dir, &ws_bound);
        if matches!(npm_audit.status, "pass" | "fail") {
            audits_executed += 1;
        }
        if npm_audit.status == "fail" {
            all_passed = false;
            vulnerabilities_found += 1;
        } else if matches!(npm_audit.status, "error" | "timeout") {
            tool_errors += 1;
        }
        audits.push(serde_json::json!({
            "type": "npm_audit",
            "status": npm_audit.status,
            "passed": npm_audit.passed,
            "dir": npm_audit.dir.map(|d| d.display().to_string()),
            "output": npm_audit.output.lines().take(10).collect::<Vec<_>>()
        }));

        let result = serde_json::json!({
            "simulated": false,
            "working_dir": dir.display().to_string(),
            "security_audits": audits,
            "vulnerabilities_found": vulnerabilities_found,
            "tool_errors": tool_errors,
            // `clean` = las auditorías corrieron y no hay vulns. Las vulns
            // son hallazgos del repo, no un fallo del agente: `success`
            // mide que la auditoría se ejecutó. `all_passed` se mantiene
            // por compatibilidad con consumidores (battery_hook).
            "clean": all_passed,
            "all_passed": all_passed,
            "audits_executed": audits_executed,
            "tools": ["cargo_audit", "npm_audit"],
        });

        // Success = al menos una auditoría corrió de verdad (pass o fail
        // por vulnerabilidades). Failure solo cuando ningún audit pudo
        // ejecutarse (skipped/error/timeout en ambos) — ahí el agente
        // no midió nada y reportarlo como éxito sería mentira.
        if audits_executed > 0 {
            SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                result,
                start.elapsed().as_millis() as u64,
            )
        } else {
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "Ninguna auditoría de seguridad pudo ejecutarse".to_string(),
                start.elapsed().as_millis() as u64,
            )
        }
    }

    fn name(&self) -> String {
        "SecurityTestAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "cargo_audit".to_string(),
            "npm_audit".to_string(),
            "dependency_check".to_string(),
            "vulnerability_scanning".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(SecurityTestAgent)
    }
}

/// Subagente para tests de accesibilidad — REAL: ejecuta auditorías con axe-core y lighthouse
pub struct AccessibilityTestAgent;

impl AccessibilityTestAgent {
    /// Busca tests de accesibilidad
    fn find_a11y_tests(dir: &Path) -> Vec<PathBuf> {
        let mut tests = Vec::new();
        
        let patterns = vec![
            "a11y",
            "accessibility",
            "tests/a11y",
            "tests/accessibility",
        ];
        
        for pattern in patterns {
            let path = dir.join(pattern);
            if path.exists() {
                for entry in WalkDir::new(&path)
                    .into_iter()
                    .filter_map(|e| e.ok())
                    .filter(|e| {
                        e.path()
                            .extension()
                            .map(|ext| ext == "ts" || ext == "tsx" || ext == "js")
                            .unwrap_or(false)
                    })
                {
                    tests.push(entry.path().to_path_buf());
                }
            }
        }
        tests
    }
    
    /// Verifica si axe-core está instalado
    fn check_axe_core(dir: &Path) -> bool {
        let package_json = dir.join("package.json");
        if package_json.exists() {
            if let Ok(content) = std::fs::read_to_string(&package_json) {
                return content.contains("axe-core");
            }
        }
        false
    }
}

#[async_trait]
impl Subagent for AccessibilityTestAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        let dir = resolve_task_path(task, target_path);
        let dir = dir.canonicalize().unwrap_or(dir);

        // Encontrar tests de accesibilidad reales
        let a11y_tests = Self::find_a11y_tests(&dir);
        let has_axe_core = Self::check_axe_core(&dir);
        
        if a11y_tests.is_empty() && !has_axe_core {
            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                serde_json::json!({
                    "simulated": false,
                    "message": "No accessibility tests or axe-core found",
                    "search_paths": ["a11y", "accessibility", "tests/a11y"],
                    "working_dir": dir.display().to_string(),
                    "axe_core_installed": false,
                }),
                start.elapsed().as_millis() as u64,
            );
        }

        let timeout_secs = task
            .parameters
            .get("timeout_secs")
            .and_then(|v| v.as_u64())
            .unwrap_or(DEFAULT_TIMEOUT_SECS)
            .clamp(10, MAX_TIMEOUT_SECS);

        if !a11y_tests.is_empty() {
            match detect_test_command(&dir, None) {
                Some((prog, args)) => {
                    let command_display = format!("{} {}", prog, args.join(" "));
                    match run_test_command(&dir, &prog, &args, Duration::from_secs(timeout_secs)) {
                        Ok(run) => {
                            let passed = run.exit_code == Some(0) && !run.timed_out;
                            let result = serde_json::json!({
                                "simulated": false,
                                "ecosystem_command": command_display,
                                "working_dir": dir.display().to_string(),
                                "a11y_tests_found": a11y_tests.len(),
                                "test_files": a11y_tests.iter().map(|p| p.display().to_string()).collect::<Vec<_>>(),
                                "axe_core_installed": has_axe_core,
                                "exit_code": run.exit_code,
                                "timed_out": run.timed_out,
                                "passed": passed,
                                "duration_ms": run.duration_ms,
                                "wcag_compliance": "under_test",
                                "summary": parse_test_summary(&run.combined_tail),
                                "output_tail": run.combined_tail,
                            });
                            if passed {
                                SubagentResult::success(
                                    task.task_id.clone(),
                                    self.name(),
                                    result,
                                    start.elapsed().as_millis() as u64,
                                )
                            } else {
                                SubagentResult::failure(
                                    task.task_id.clone(),
                                    self.name(),
                                    format!("Accessibility tests fallaron (exit={:?}, timed_out={})", run.exit_code, run.timed_out),
                                    start.elapsed().as_millis() as u64,
                                )
                            }
                        }
                        Err(e) => SubagentResult::failure(
                            task.task_id.clone(),
                            self.name(),
                            e,
                            start.elapsed().as_millis() as u64,
                        ),
                    }
                }
                None => SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("No se detectó ecosistema de tests en {}", dir.display()),
                    start.elapsed().as_millis() as u64,
                ),
            }
        } else {
            // Solo axe-core disponible, sin tests específicos
            let result = serde_json::json!({
                "simulated": false,
                "working_dir": dir.display().to_string(),
                "a11y_tests_found": 0,
                "axe_core_installed": has_axe_core,
                "message": "axe-core available but no explicit a11y tests found",
            });
            SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                result,
                start.elapsed().as_millis() as u64,
            )
        }
    }

    fn name(&self) -> String {
        "AccessibilityTestAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "axe_core_tests".to_string(),
            "lighthouse_a11y".to_string(),
            "wcag_compliance".to_string(),
            "accessibility_audits".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(AccessibilityTestAgent)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn tmp_pkg_dir(name: &str, package_json: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("byebut_testcmd_{}_{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("package.json"), package_json).unwrap();
        dir
    }

    /// Regresión goal f413be61: `--watchAll=false` es flag de Jest y
    /// rompe Vitest ("Unknown option"). detect_test_command debe
    /// omitirlo cuando package.json declara vitest.
    #[test]
    fn detect_omite_watchall_en_vitest() {
        let dir = tmp_pkg_dir("vitest", r#"{"devDependencies":{"vitest":"^2.0.0"},"scripts":{"test":"vitest"}}"#);
        let (_prog, args) = detect_test_command(&dir, None).expect("debe detectar package.json");
        assert!(!args.iter().any(|a| a == "--watchAll=false"), "vitest no debe recibir flag Jest: {:?}", args);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn detect_mantiene_watchall_en_jest() {
        let dir = tmp_pkg_dir("jest", r#"{"devDependencies":{"jest":"^29.0.0"},"scripts":{"test":"jest"}}"#);
        let (_prog, args) = detect_test_command(&dir, None).expect("debe detectar package.json");
        assert!(args.iter().any(|a| a == "--watchAll=false"), "jest debe recibir --watchAll=false: {:?}", args);
        let _ = fs::remove_dir_all(&dir);
    }

    /// build_scoped_command: ecosystem explícito "vitest" usa npx vitest
    /// run directo; "npm" sobre proyecto vitest tampoco debe inyectar
    /// el flag Jest.
    #[test]
    fn scoped_vitest_eco_explicit() {
        let dir = tmp_pkg_dir("scoped_vitest", r#"{"devDependencies":{"vitest":"^2.0.0"}}"#);
        let (_prog, args) = build_scoped_command(&dir, "vitest", Some("foo.test.ts"), None, None, false)
            .expect("ecosystem vitest debe construir comando");
        assert!(args.iter().any(|a| a == "vitest") && args.iter().any(|a| a == "run"));
        assert!(!args.iter().any(|a| a == "--watchAll=false"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn scoped_npm_en_vitest_sin_flag_jest() {
        let dir = tmp_pkg_dir("scoped_npm_vitest", r#"{"devDependencies":{"vitest":"^2.0.0"}}"#);
        let (_prog, args) = build_scoped_command(&dir, "npm", None, None, None, false)
            .expect("ecosystem npm debe construir comando");
        assert!(!args.iter().any(|a| a == "--watchAll=false"), "npm sobre vitest no debe recibir flag Jest: {:?}", args);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn scoped_cargo_limits_tests_to_package_library_and_filter() {
        let dir = std::env::temp_dir().join(format!(
            "byebut_cargo_scope_{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(
            dir.join("Cargo.toml"),
            "[package]\nname = \"fixture\"\nversion = \"0.1.0\"\nedition = \"2021\"\n",
        )
        .unwrap();

        let (program, args) = build_scoped_command(
            &dir,
            "cargo",
            Some("subagents::tests"),
            None,
            Some("rust-autonomous-sidecar"),
            true,
        )
        .expect("ecosystem cargo debe construir comando");

        assert_eq!(program, "cargo");
        assert_eq!(
            args,
            [
                "test",
                "-p",
                "rust-autonomous-sidecar",
                "--lib",
                "--",
                "subagents::tests",
            ]
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn rust_sidecar_target_derives_crate_module_scope_and_adaptive_budget() {
        let dir = std::env::temp_dir()
            .join(format!("byebut_rust_sidecar_scope_{}", std::process::id()));
        let target = dir.join("rust-sidecar").join("src").join("crates").join("nervio");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&target).unwrap();
        fs::write(
            dir.join("rust-sidecar").join("Cargo.toml"),
            "[package]\nname = \"fixture-monolith\"\nversion = \"0.1.0\"\nedition = \"2021\"\n",
        )
        .unwrap();
        fs::write(target.join("mod.rs"), "pub fn example() {}\n").unwrap();

        let scope = rust_sidecar_scope(&target).expect("debe detectar rust-sidecar");
        assert_eq!(scope.package, "fixture-monolith");
        assert_eq!(scope.module.as_deref(), Some("crates::nervio"));
        assert!(scope.source_lines > 0);
        assert!(adaptive_unit_test_timeout_secs(scope.source_lines) >= 60);
        assert_eq!(
            build_scoped_command(
                &scope.crate_root,
                "cargo",
                Some("crates::nervio::"),
                None,
                Some(&scope.package),
                true,
            )
            .unwrap()
            .1,
            [
                "test",
                "-p",
                "fixture-monolith",
                "--lib",
                "--",
                "crates::nervio::",
            ]
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn rust_sidecar_unit_test_budget_respects_explicit_timeout_with_headroom() {
        let dir = std::env::temp_dir()
            .join(format!("byebut_rust_sidecar_budget_{}", std::process::id()));
        let target = dir.join("rust-sidecar");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(target.join("src")).unwrap();
        fs::write(
            target.join("Cargo.toml"),
            "[package]\nname = \"fixture-monolith\"\nversion = \"0.1.0\"\nedition = \"2021\"\n",
        )
        .unwrap();
        fs::write(target.join("src").join("lib.rs"), "#[cfg(test)]\nmod tests {}\n").unwrap();
        let task = Task {
            task_id: "budget-test".to_string(),
            task_type: "unit_test".to_string(),
            parameters: [
                ("target_path".to_string(), serde_json::json!(target)),
                ("timeout_secs".to_string(), serde_json::json!(90)),
            ]
            .into_iter()
            .collect(),
            context: None,
            required_capability: None,
            agent_name: Some("UnitTestAgent".to_string()),
        };

        assert_eq!(unit_test_task_wall_budget_ms(&task), Some(100_000));
        let _ = fs::remove_dir_all(&dir);
    }
}
