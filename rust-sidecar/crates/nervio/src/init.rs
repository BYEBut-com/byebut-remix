use crate::config::NervioConfig;
use crate::graph::{Graph, Node, Status};
use crate::paths::NervioDir;
use crate::{err, Result};
use crate::{Body, CommitmentLedger};
use std::fs;
use std::path::Path;

pub struct InitOpts {
    pub name: String,
    pub kind: String,
    pub force: bool,
}

pub fn init_at(root: &Path, opts: InitOpts) -> Result<NervioDir> {
    let dir = NervioDir::new(root);
    if dir.nervio.exists() && !opts.force {
        let cfg = dir.config_path();
        if cfg.exists() {
            return err(format!(
                "already initialized at {} (pass --force to rewrite templates)",
                dir.nervio.display()
            ));
        }
    }
    dir.ensure_layout()?;

    let mut cfg = NervioConfig::default();
    cfg.project.name = opts.name;
    cfg.project.kind = opts.kind;
    cfg.save(&dir.config_path())?;

    fs::write(dir.reflexes_path(), DEFAULT_REFLEXES)?;

    let mut body = Body {
        project: cfg.project.name.clone(),
        kind: cfg.project.kind.clone(),
        ..Default::default()
    };
    body.pulse(&cfg, &dir)?;
    body.save(&dir.body_path())?;

    let mut graph = Graph::default();
    graph.upsert(Node {
        id: "T1".into(),
        title: "Declare units and cell path contracts in nervio.toml".into(),
        status: Status::Open,
        owner: Some("brain".into()),
        paths: vec![".nervio/nervio.toml".into()],
        units: vec![],
        depends_on: vec![],
        independent: true,
        done_when: vec!["units listed".into(), "cell paths narrowed".into()],
        invariants: vec!["medulla stays deterministic".into()],
        note: Some("Do this before spawning writers.".into()),
        updated: None,
    });
    graph.save(&dir.graph_path())?;

    CommitmentLedger::default().save(&dir.commitments_path())?;
    fs::write(dir.events_path(), "")?;
    fs::write(dir.decision_log_path(), "")?;
    fs::write(dir.decisions_path(), "# Decisions\n\n")?;

    write_cell_contracts(&dir, &cfg)?;
    write_hooks(&dir)?;
    fs::write(dir.root.join(".nervio-ignore-hint"), HINT)?;

    Ok(dir)
}

fn write_cell_contracts(dir: &NervioDir, cfg: &NervioConfig) -> Result<()> {
    for (id, spec) in &cfg.cells {
        let p = dir.cells_dir().join(format!("{id}.md"));
        let md = format!(
            "# Cell `{id}`\n\n- role: {}\n- write: {:?}\n- observe: {:?}\n\n## Contract\n\nYou publish events. You do not coordinate by chat.\nBefore writing: `nervio intent --from {id} --path <file>`\nAfter writing: `nervio event --from {id} --kind implement --path <file>`\nAfter a slice: `nervio event --from {id} --kind cell_done --task <id>`\n",
            spec.role, spec.paths, spec.observe
        );
        fs::write(p, md)?;
    }
    Ok(())
}

fn write_hooks(dir: &NervioDir) -> Result<()> {
    let hooks = dir.nervio.join("hooks");
    fs::create_dir_all(&hooks)?;
    fs::write(
        hooks.join("post-change.sh"),
        r#"#!/bin/sh
# Call from git hooks, file watchers, firmware flash scripts, CI.
# Usage: post-change.sh <from> <kind> [path...]
set -eu
FROM="${1:-hook:fs}"
KIND="${2:-adjust}"
shift 2 || true
ARGS=""
for p in "$@"; do
  ARGS="$ARGS --path $p"
done
if command -v nervio >/dev/null 2>&1; then
  nervio event --from "$FROM" --kind "$KIND" $ARGS
  nervio tick
  nervio handoff
fi
"#,
    )?;
    // best-effort executable bit
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let p = hooks.join("post-change.sh");
        let mut perm = fs::metadata(&p)?.permissions();
        perm.set_mode(0o755);
        fs::set_permissions(&p, perm)?;
    }
    fs::write(
        hooks.join("git-post-commit.sample"),
        r#"#!/bin/sh
# Copy to .git/hooks/post-commit
ROOT="$(git rev-parse --show-toplevel)"
if [ -x "$ROOT/.nervio/hooks/post-change.sh" ]; then
  "$ROOT/.nervio/hooks/post-change.sh" hook:git commit
fi
"#,
    )?;
    Ok(())
}

const DEFAULT_REFLEXES: &str = r#"# Human-readable copy of the rules the medulla enforces.
# The binary does not interpret this file yet: the rules live in code.
# Edit nervio.toml for weights, units, cell paths, max_parallel.

[rules]
ownership_required = true
commitment_conflicts_reject = true
coupled_work_is_serial = true
independent_work_may_parallelize = true
verify_gate_before_done = true
unknown_cell_rejected = true
human_and_hooks_bypass_ownership = true
"#;

const HINT: &str = "This file is only a breadcrumb. The system lives in .nervio/\n";
