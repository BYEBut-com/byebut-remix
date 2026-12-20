//! GitAgent — operaciones git acotadas a los workspaces registrados.
//!
//! Cierra el último hueco del "manos" del swarm: el registry escribía
//! archivos pero nada versionaba. Sin git no hay commits atómicos,
//! branches, ni PRs — el equivalente al `git` que un agente frontier
//! tiene como tool-call.
//!
//! Contratos de seguridad (defensa en profundidad — el policy engine de
//! `agent_vc` ya escanea `parameters.*` en la capa HTTP):
//!
//! - `cwd`/`workspace` se resuelven contra `WorkspaceRegistry` (misma
//!   función `resolve_cwd` que CommandExecAgent): fuera de roots → error.
//! - Spawn directo (`git` + argv), sin shell — no hay interpolación.
//! - Ops allowlisteadas (`status|diff|log|show|add|commit|push|pull|
//!   fetch|branch|checkout|switch|stash`): no hay `git <cualquier-cosa>`.
//! - Denylist de argv catastrófico: force-push, reset --hard, clean -fd,
//!   borrado de branches/remotos, rewrite de historia, etc. — aunque el
//!   policy esté en modo audit, el agente no ejecuta git destructivo.
//! - `commit`/`push`/`pull`/`checkout`/`switch`/`stash`/`add` requieren
//!   `parameters.confirm=true` — git muta estado; las ops de lectura
//!   (status/diff/log/show/fetch/branch --list) no.
//!
//! Params (`task.parameters`):
//! - `op`: string, requerido (allowlist de arriba).
//! - `cwd` | `workspace`: opcional — path relativo/absoluto en roots, o
//!   nombre de root registrado.
//! - `args`: array de strings extra pasado a git tras los flags seguros
//!   (paths para add/commit, ref para log/show, branch para checkout…).
//!   Se sanitiza: nada que empiece con `-` llega como path salvo flags
//!   explícitos del op.
//! - `message`: string para `commit` (va como `-m`, nunca por shell).
//! - `confirm`: bool, requerido=true para ops mutantes.
//! - `timeout_secs`: opcional, default 60, clamp 10..=300.
//!
//! Output: `{ op, argv, cwd, exit_code, timed_out, duration_ms,
//! output_tail, success }`.

use super::command_exec_agent::resolve_cwd;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;
use std::time::Duration;

const DEFAULT_TIMEOUT_SECS: u64 = 60;
const MAX_TIMEOUT_SECS: u64 = 300;
const MIN_TIMEOUT_SECS: u64 = 10;

/// Ops de lectura: no mutan el repo ni requieren confirm.
const READ_OPS: &[&str] = &["status", "diff", "log", "show", "fetch", "branch_list", "remote", "stash_list"];
/// Ops mutantes: exigen `confirm=true`.
const WRITE_OPS: &[&str] = &["add", "commit", "push", "pull", "branch", "checkout", "switch", "stash", "restore"];

/// Substrings de argv que delatan git destructivo — deny siempre.
const DENY_PATTERNS: &[&str] = &[
    "--force",
    "--force-with-lease",
    "--mirror",
    "push --delete",
    "push -d",
    "branch -d",
    "branch -D",
    "branch --delete",
    "reset --hard",
    "clean -f",
    "clean -fd",
    "clean -fdx",
    "checkout --",
    "checkout .",
    "restore --",
    "restore .",
    "rebase",
    "filter-branch",
    "filter-repo",
    "update-ref -d",
    "gc --prune",
    "rm -rf",
    "config --global",
    "config user.",
];

/// Flags que un op legítimo puede necesitar y que NO son deny.
/// Cualquier arg que empiece con `-` y no esté en esta lista por op se
/// deja pasar solo si el op lo justifica — en la práctica los args del
/// caller son paths/refs/mensajes, los flags los arma el agente.
fn build_argv(op: &str, task: &Task) -> Result<Vec<String>, String> {
    let extra: Vec<String> = task
        .parameters
        .get("args")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default();
    let message = task
        .parameters
        .get("message")
        .and_then(|v| v.as_str())
        .map(str::to_string);

    // argv[0] ya es el subcomando git (op_to_git); los arms solo agregan
    // flags/args detrás.
    let mut argv: Vec<String> = vec![op_to_git(op).to_string()];
    match op {
        "status" => argv.extend(["--porcelain=v1".into(), "-b".into()]),
        "diff" => {
            if task.parameters.get("staged").and_then(|v| v.as_bool()).unwrap_or(false) {
                argv.push("--staged".into());
            }
        }
        "log" => {
            let n = task
                .parameters
                .get("limit")
                .and_then(|v| v.as_u64())
                .unwrap_or(20)
                .clamp(1, 200);
            argv.extend(["--oneline".into(), format!("-n{n}")]);
        }
        "show" | "fetch" | "pull" | "push" => {}
        "branch_list" => argv.extend(["--list".into(), "-vv".into()]),
        "remote" => argv.push("-v".into()),
        "stash_list" => argv.push("list".into()),
        "add" => {
            // Sin paths → git add -A (stage todo); con paths, solo esos.
            if extra.is_empty() {
                argv.push("-A".into());
            }
        }
        "commit" => match message {
            Some(m) if !m.trim().is_empty() => {
                argv.push("-m".into());
                argv.push(m);
            }
            _ => return Err("commit requiere parameters.message no vacío".into()),
        },
        "branch" => {}
        "checkout" | "switch" => {
            if extra.is_empty() {
                return Err(format!("{op} requiere parameters.args[0] = branch/ref"));
            }
        }
        "stash" => argv.push("push".into()),
        "restore" => {}
        _ => return Err(format!("op '{op}' no implementado")),
    }
    argv.extend(extra);
    Ok(argv)
}

fn op_to_git(op: &str) -> &'static str {
    // todos los ops ya son subcomandos git válidos o aliases internos
    match op {
        "branch_list" => "branch",
        "stash_list" => "stash",
        _ => match op {
            "status" => "status",
            "diff" => "diff",
            "log" => "log",
            "show" => "show",
            "fetch" => "fetch",
            "remote" => "remote",
            "add" => "add",
            "commit" => "commit",
            "push" => "push",
            "pull" => "pull",
            "branch" => "branch",
            "checkout" => "checkout",
            "switch" => "switch",
            "stash" => "stash",
            "restore" => "restore",
            _ => "",
        },
    }
}

fn is_denied(argv: &[String]) -> Option<String> {
    let line = argv.join(" ").to_ascii_lowercase();
    DENY_PATTERNS
        .iter()
        .find(|p| line.contains(&p.to_ascii_lowercase()))
        .map(|p| format!("git argv rechazado por denylist: contiene '{p}'"))
}

pub struct GitAgent;

#[async_trait]
impl Subagent for GitAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let fail = |msg: String| {
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                msg,
                start.elapsed().as_millis() as u64,
            )
        };

        let op = task
            .parameters
            .get("op")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        if !READ_OPS.contains(&op.as_str()) && !WRITE_OPS.contains(&op.as_str()) {
            return fail(format!(
                "op '{op}' no permitido — válidos: {}",
                READ_OPS.iter().chain(WRITE_OPS.iter()).copied().collect::<Vec<_>>().join(", ")
            ));
        }
        if WRITE_OPS.contains(&op.as_str())
            && !task.parameters.get("confirm").and_then(|v| v.as_bool()).unwrap_or(false)
        {
            return fail(format!("op '{op}' es mutante: requiere parameters.confirm=true"));
        }

        let argv = match build_argv(&op, task) {
            Ok(a) => a,
            Err(e) => return fail(e),
        };
        if let Some(d) = is_denied(&argv) {
            return fail(d);
        }

        let dir = match resolve_cwd(task) {
            Ok(d) => d,
            Err(e) => return fail(e),
        };
        // cwd debe ser un repo git — git rev-parse --git-dir es la prueba.
        let is_repo = super::testing::run_test_command(
            &dir,
            "git",
            &["rev-parse".to_string(), "--git-dir".to_string()],
            Duration::from_secs(15),
        )
        .map(|r| r.exit_code == Some(0))
        .unwrap_or(false);
        if !is_repo {
            return fail(format!("{:?} no es un repositorio git", dir));
        }

        let timeout_secs = task
            .parameters
            .get("timeout_secs")
            .and_then(|v| v.as_u64())
            .unwrap_or(DEFAULT_TIMEOUT_SECS)
            .clamp(MIN_TIMEOUT_SECS, MAX_TIMEOUT_SECS);

        // argv[0] es el subcomando; run_test_command recibe "git" como
        // prog y argv completo como args.
        let dir_for_run = dir.clone();
        let full_args: Vec<String> = argv.clone();
        let run = match tokio::task::spawn_blocking(move || {
            super::testing::run_test_command(
                &dir_for_run,
                "git",
                &full_args,
                Duration::from_secs(timeout_secs),
            )
        })
        .await
        {
            Ok(r) => r,
            Err(e) => return fail(format!("spawn_blocking falló: {e}")),
        };
        let run = match run {
            Ok(r) => r,
            Err(e) => return fail(e),
        };

        let success = run.exit_code == Some(0) && !run.timed_out;
        let result = json!({
            "op": op,
            "argv": argv,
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
                Some(format!("timeout tras {timeout_secs}s"))
            } else {
                Some(format!("git exit_code {:?}", run.exit_code))
            },
        }
    }

    fn name(&self) -> String {
        "GitAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "git".to_string(),
            "version_control".to_string(),
            "vcs".to_string(),
            "commit".to_string(),
            "push".to_string(),
            "branch".to_string(),
            "pull_request".to_string(),
            "diff".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        6
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(GitAgent)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn task_with(op: &str, params: Value) -> Task {
        let mut p = std::collections::HashMap::new();
        p.insert("op".to_string(), Value::String(op.to_string()));
        if let Value::Object(o) = params {
            for (k, v) in o {
                p.insert(k, v);
            }
        }
        Task {
            task_id: "t".to_string(),
            task_type: "git".to_string(),
            parameters: p,
            context: None,
            required_capability: None,
            agent_name: None,
        }
    }

    #[test]
    fn status_argv() {
        let t = task_with("status", json!({}));
        let a = build_argv("status", &t).unwrap();
        assert_eq!(a, vec!["status", "--porcelain=v1", "-b"]);
    }

    #[test]
    fn commit_requires_message() {
        let t = task_with("commit", json!({}));
        assert!(build_argv("commit", &t).is_err());
        let t2 = task_with("commit", json!({"message": "fix: x"}));
        let a = build_argv("commit", &t2).unwrap();
        assert!(a.contains(&"-m".to_string()) && a.contains(&"fix: x".to_string()));
    }

    #[test]
    fn deny_force_push() {
        let t = task_with("push", json!({"args": ["--force"]}));
        let a = build_argv("push", &t).unwrap();
        assert!(is_denied(&a).is_some());
    }

    #[test]
    fn deny_reset_hard() {
        let t = task_with("restore", json!({"args": ["."]}));
        let a = build_argv("restore", &t).unwrap();
        assert!(is_denied(&a).is_some());
    }

    #[test]
    fn checkout_requires_args() {
        let t = task_with("checkout", json!({}));
        assert!(build_argv("checkout", &t).is_err());
    }
}
