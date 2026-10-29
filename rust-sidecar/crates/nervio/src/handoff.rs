use crate::System;
use crate::graph::Status;
use crate::time::now_rfc3339;
use crate::Result;

/// Projection any new cell (or a device waking from sleep) can read in one glance.
pub fn render(sys: &System) -> String {
    let mut s = String::new();
    s.push_str(&format!("# Handoff — {}\n\n", sys.config.project.name));
    s.push_str(&format!("Updated: {}\n\n", now_rfc3339()));
    s.push_str("## Body\n\n");
    s.push_str(&format!(
        "- kind: {}\n- revision: {}\n- branch: {}\n- dirty: {}\n- host: {}\n\n",
        sys.body.kind,
        sys.body.revision.as_deref().unwrap_or("-"),
        sys.body.branch.as_deref().unwrap_or("-"),
        sys.body.dirty,
        sys.body
            .device
            .hostname
            .as_deref()
            .unwrap_or("-")
    ));

    s.push_str("## Live work\n\n");
    let live = sys.graph.open_nodes();
    if live.is_empty() {
        s.push_str("_none_\n\n");
    } else {
        for n in live {
            s.push_str(&format!(
                "- `{}` [{}] owner={} paths={:?}\n  {}\n",
                n.id,
                status(&n.status),
                n.owner.as_deref().unwrap_or("-"),
                n.paths,
                n.title
            ));
        }
        s.push('\n');
    }

    s.push_str("## Open commitments\n\n");
    let open: Vec<_> = sys.commitments.open_items().collect();
    if open.is_empty() {
        s.push_str("_none_\n\n");
    } else {
        for c in open {
            s.push_str(&format!(
                "- `{}` cell={} paths={:?}\n",
                c.id, c.cell, c.paths
            ));
        }
        s.push('\n');
    }

    s.push_str("## Last events\n\n");
    for ev in sys.events.iter().rev().take(8) {
        s.push_str(&format!(
            "- {} `{}` {} {:?}\n",
            ev.ts,
            ev.kind.as_str(),
            ev.from,
            ev.paths
        ));
    }
    if sys.events.is_empty() {
        s.push_str("_none_\n");
    }
    s.push('\n');

    s.push_str("## How to continue\n\n");
    s.push_str("1. Read this file. Do not invent prior context.\n");
    s.push_str("2. `nervio status` then `nervio intent --from <cell> --path <file>` before writing.\n");
    s.push_str("3. Publish an event when you adjust, implement, test, or finish a slice.\n");
    s.push_str("4. Never write a path you do not own. The medulla will reject it.\n");
    s
}

pub fn write(sys: &System) -> Result<()> {
    std::fs::write(sys.dir.handoff_path(), render(sys))?;
    Ok(())
}

fn status(st: &Status) -> &'static str {
    match st {
        Status::Open => "open",
        Status::Claimed => "claimed",
        Status::Doing => "doing",
        Status::Blocked => "blocked",
        Status::Review => "review",
        Status::Done => "done",
        Status::Cancelled => "cancelled",
    }
}
