//! CommandExecAgent — ejecución de comandos de SO acotada al workspace.
//!
//! Cierra el muro que tenían los agentes especializados: UnitTestAgent solo
//! corre test runners detectados por ecosistema y CompilerFixAgent solo
//! `cargo check`. Tareas greenfield necesitan comandos arbitrarios:
//! `cargo build`, `cargo add`, `ffmpeg`, descargas (curl/Invoke-WebRequest),
//! scripts one-shot, etc.
//!
//! Contratos de seguridad (defensa en profundidad — el policy engine de
//! `agent_vc` ya escanea `parameters.command` en la capa HTTP):
//!
//! - `cwd` se resuelve contra `WorkspaceRegistry`: paths absolutos deben
//!   vivir dentro de un root registrado; relativos se anclan al root
//!   primario. Fuera de roots → error, nunca se ejecuta.
//! - Spawn directo (`prog` + `args`), sin shell intermedio — no hay
//!   interpolación de metacaracteres. En Windows los wrappers `.cmd/.bat`
//!   y npm/npx/pnpm/yarn pasan por `cmd /c` (mismo criterio que testing.rs).
//! - Denylist catastrófica in-agent (espejo de `config/policy_lists.json`
//!   deny): aunque el policy esté en modo audit, el agente no ejecuta
//!   comandos destructivos del sistema.
//! - `timeout_secs` clamp 10..=600 — el wall budget del contrato es 900s;
//!   un comando colgado muere por timeout propio antes que por abort.
//!
//! Params (`task.parameters`):
//! - `command`: string "prog arg1 arg2 ..." u objeto
//!   `{ "command": "prog", "args": ["a","b"] }` (args top-level también vale).
//! - `cwd`: opcional — path relativo al workspace o absoluto dentro de roots.
//! - `timeout_secs`: opcional, default 300.
//!
//! Output: `{ command, cwd, exit_code, timed_out, duration_ms,
//! output_tail, success }` — `output_tail` son los últimos ~64KB de
//! stdout+stderr combinados (mismo cap que los test runners).

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::time::Duration;

const DEFAULT_TIMEOUT_SECS: u64 = 300;
const MAX_TIMEOUT_SECS: u64 = 600;
const MIN_TIMEOUT_SECS: u64 = 10;

/// Patrones catastróficos que el agente rechaza siempre (minúsculas,
/// substring match sobre el comando completo). Espejo deliberado del
/// deny de `config/policy_lists.json` + classics de destrucción de SO.
const CATASTROPHIC_PATTERNS: &[&str] = &[
    "rm -rf /",
    "rm -rf ~",
    "rm -rf c:\\",
    "del /s /q c:\\",
    "format c:",
    "format d:",
    "mkfs",
    "dd if=",
    ":(){ :|:& };:",
    "shutdown",
    "restart-computer",
    "stop-computer",
    "reg delete",
    "cipher /w",
];

/// Wrappers que en Windows necesitan `cmd /c` para resolverse (.cmd/.bat
/// no son ejecutables directos para CreateProcess sin shell).
fn needs_cmd_wrapper(prog: &str) -> bool {
    if !cfg!(windows) {
        return false;
    }
    let p = prog.to_ascii_lowercase();
    matches!(
        p.as_str(),
        "npm" | "npx" | "pnpm" | "yarn" | "cmd" | "powershell" | "pwsh" | "bun"
    ) || p.ends_with(".cmd")
        || p.ends_with(".bat")
}

fn parse_command_param(task: &Task) -> Result<(String, Vec<String>), String> {
    let raw = task
        .parameters
        .get("command")
        .ok_or_else(|| "parameters.command requerido (string 'prog args' u objeto {command, args[]})".to_string())?;

    let (prog, mut args) = match raw {
        Value::String(s) => {
            let mut it = s.split_whitespace();
            match it.next() {
                Some(p) => (p.to_string(), it.map(str::to_string).collect::<Vec<_>>()),
                None => return Err("command vacío".to_string()),
            }
        }
        Value::Object(o) => {
            let p = o
                .get("command")
                .and_then(|v| v.as_str())
                .unwrap_or_default()
                .to_string();
            if p.is_empty() {
                return Err("command.command requerido".to_string());
            }
            let a = o
                .get("args")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str().map(str::to_string))
                        .collect::<Vec<_>>()
                })
                .unwrap_or_default();
            (p, a)
        }
        _ => return Err("parameters.command debe ser string u objeto".to_string()),
    };

    // args top-level del task como fallback (mismo criterio que ACP terminal).
    if args.is_empty() {
        if let Some(arr) = task.parameters.get("args").and_then(|v| v.as_array()) {
            args = arr
                .iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect();
        }
    }
    Ok((prog, args))
}

/// Resuelve `cwd` contra el WorkspaceRegistry — mismo guard anti-escape
/// que test_execution_agent: fuera de roots registrados no se ejecuta.
/// `pub(crate)` para reuso por GitAgent (mismo boundary de cwd).
pub(crate) fn resolve_cwd(task: &Task) -> Result<PathBuf, String> {
    let registry = crate::subagents::workspace_registry::WorkspaceRegistry::shared();
    let cwd_param = task.parameters.get("cwd").and_then(|v| v.as_str());
    let dir = match cwd_param {
        Some(c) => {
            let p = PathBuf::from(c);
            if p.is_absolute() {
                p
            } else {
                registry.primary().join(&p)
            }
        }
        None => registry.primary(),
    };
    let dir = dir.canonicalize().unwrap_or(dir);
    if !registry.roots_containing(&dir).unwrap_or(false) {
        return Err(format!(
            "cwd '{:?}' queda fuera de los workspaces registrados",
            cwd_param.unwrap_or(".")
        ));
    }
    Ok(dir)
}

fn is_catastrophic(command_line: &str) -> bool {
    let lower = command_line.to_ascii_lowercase();
    CATASTROPHIC_PATTERNS.iter().any(|p| lower.contains(p))
}

pub struct CommandExecAgent;

#[async_trait]
impl Subagent for CommandExecAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let (prog, args) = match parse_command_param(task) {
            Ok(v) => v,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("Parámetros inválidos: {e}"),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let command_line = std::iter::once(prog.as_str())
            .chain(args.iter().map(|s| s.as_str()))
            .collect::<Vec<_>>()
            .join(" ");
        if is_catastrophic(&command_line) {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("Comando rechazado por denylist de seguridad: {command_line}"),
                start.elapsed().as_millis() as u64,
            );
        }

        let dir = match resolve_cwd(task) {
            Ok(d) => d,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    e,
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let timeout_secs = task
            .parameters
            .get("timeout_secs")
            .and_then(|v| v.as_u64())
            .unwrap_or(DEFAULT_TIMEOUT_SECS)
            .clamp(MIN_TIMEOUT_SECS, MAX_TIMEOUT_SECS);

        // Wrappers Windows: `npm test` → `cmd /c npm test`.
        let (prog, args): (String, Vec<String>) = if needs_cmd_wrapper(&prog) {
            let mut a = vec!["/c".to_string(), prog];
            a.extend(args);
            ("cmd".to_string(), a)
        } else {
            (prog, args)
        };

        let dir_for_run = dir.clone();
        let prog_for_run = prog.clone();
        let args_for_run = args.clone();
        let run = match tokio::task::spawn_blocking(move || {
            super::testing::run_test_command(
                &dir_for_run,
                &prog_for_run,
                &args_for_run,
                Duration::from_secs(timeout_secs),
            )
        })
        .await
        {
            Ok(r) => r,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("spawn_blocking falló: {e}"),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let run = match run {
            Ok(r) => r,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    e,
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let success = run.exit_code == Some(0) && !run.timed_out;
        let result = json!({
            "command": command_line,
            "cwd": dir.display().to_string(),
            "exit_code": run.exit_code,
            "timed_out": run.timed_out,
            "duration_ms": run.duration_ms,
            "output_tail": run.combined_tail,
            "success": success,
        });

        SubagentResult {
            task_id: task.task_id.clone(),
            agent_name: self.name(),
            success,
            result,
            execution_time_ms: start.elapsed().as_millis() as u64,
            error: if success {
                None
            } else if run.timed_out {
                Some(format!("timeout tras {}s", timeout_secs))
            } else {
                Some(format!("exit_code {:?}", run.exit_code))
            },
        }
    }

    fn name(&self) -> String {
        "CommandExecAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "shell".to_string(),
            "command_exec".to_string(),
            "process".to_string(),
            "build".to_string(),
            "run_binary".to_string(),
            "download".to_string(),
            "tooling".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        7
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(CommandExecAgent)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_string_command() {
        let mut params = std::collections::HashMap::new();
        params.insert(
            "command".to_string(),
            Value::String("cargo build --release".to_string()),
        );
        let task = Task {
            task_id: "t".to_string(),
            task_type: "shell".to_string(),
            parameters: params,
            context: None,
            required_capability: None,
            agent_name: None,
        };
        let (prog, args) = parse_command_param(&task).unwrap();
        assert_eq!(prog, "cargo");
        assert_eq!(args, vec!["build", "--release"]);
    }

    #[test]
    fn parses_object_command() {
        let mut params = std::collections::HashMap::new();
        params.insert(
            "command".to_string(),
            serde_json::json!({"command": "ffmpeg", "args": ["-i", "in.mp4"]}),
        );
        let task = Task {
            task_id: "t".to_string(),
            task_type: "shell".to_string(),
            parameters: params,
            context: None,
            required_capability: None,
            agent_name: None,
        };
        let (prog, args) = parse_command_param(&task).unwrap();
        assert_eq!(prog, "ffmpeg");
        assert_eq!(args, vec!["-i", "in.mp4"]);
    }

    #[test]
    fn catastrophic_patterns_detected() {
        assert!(is_catastrophic("rm -rf /"));
        assert!(is_catastrophic("sudo shutdown now"));
        assert!(!is_catastrophic("cargo build --release"));
        assert!(!is_catastrophic("ffmpeg -i a.mp4 b.mp4"));
    }
}
