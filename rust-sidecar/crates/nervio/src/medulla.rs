use crate::commitment::CommitmentLedger;
use crate::config::NervioConfig;
use crate::coupling::{classify, Coupling};
use crate::event::{Event, EventKind};
use crate::graph::{Graph, Status};
use crate::kill::KillSwitch;
use crate::reflex::{Decision, GrowthMove, Reflex};
use crate::Result;
use std::fs::OpenOptions;
use std::io::Write;
use std::path::Path;

pub struct TickInput<'a> {
    pub cfg: &'a NervioConfig,
    pub graph: &'a Graph,
    pub commitments: &'a CommitmentLedger,
    pub event: &'a Event,
    /// Pasar `None` solo en tests que no tienen `.nervio/kill.json`.
    pub kill_switch: Option<&'a KillSwitch>,
}

pub struct TickResult {
    pub decisions: Vec<Decision>,
}

/// Deterministic reflex engine. No LLM. Same input → same reflex class.
/// Si el kill switch está HALTED, cualquier intent/implement/adjust devuelve
/// Reflex::Escalate con HALT y exit 2. El tick NUNCA llama a modelos.
pub fn tick(input: TickInput<'_>) -> TickResult {
    let mut decisions = Vec::new();
    let ev = input.event;

    // ── Kill switch gate ──────────────────────────────────────────────────
    // Se verifica antes de cualquier admit/parallelize.
    // Override y Pulse sí se siguen auditando (append de evento).
    // El tick no altera el kill state; solo lo lee.
    if let Some(ks) = input.kill_switch {
        if ks.is_halted() {
            let reflex = Reflex::Escalate {
                why: format!(
                    "HALT: kill switch tripped by {} — {}",
                    ks.tripped_by.as_deref().unwrap_or("unknown"),
                    ks.reason.as_deref().unwrap_or("no reason recorded")
                ),
            };
            decisions.push(Decision::new(
                &ev.id,
                reflex,
                vec![
                    "kill switch is HALTED; no admit or parallelize".into(),
                    "reset with: nervio kill reset --from human --confirm".into(),
                ],
            ));
            return TickResult { decisions };
        }
    }

    match ev.kind {
        EventKind::WriteIntent => {
            decisions.push(decide_write_intent(input.cfg, input.commitments, ev));
        }
        EventKind::Implement | EventKind::Adjust => {
            decisions.push(decide_routing(input.cfg, input.graph, ev));
            if !ev.paths.is_empty() {
                decisions.push(decide_write_intent(input.cfg, input.commitments, ev));
            }
        }
        EventKind::CellDone | EventKind::Commit | EventKind::Test => {
            decisions.push(decide_routing(input.cfg, input.graph, ev));
            if ev.kind == EventKind::CellDone {
                decisions.push(decide_predict(input.cfg, input.graph, ev));
            }
        }
        EventKind::CellAsk => {
            decisions.push(Decision::new(
                &ev.id,
                Reflex::Consensus {
                    quorum: input.cfg.medulla.quorum,
                    topic: ev.note.clone().unwrap_or_else(|| "cell_ask".into()),
                    cells: vec![ev.from.clone(), "brain".into()],
                },
                vec!["cell asked; medulla will not invent an answer".into()],
            ));
        }
        EventKind::Override => {
            decisions.push(Decision::new(
                &ev.id,
                Reflex::Hold {
                    why: ev
                        .note
                        .clone()
                        .unwrap_or_else(|| "human override recorded".into()),
                },
                vec!["override is recorded, not interpreted".into()],
            ));
        }
        EventKind::Growth => {
            decisions.push(decide_predict(input.cfg, input.graph, ev));
        }
        EventKind::Boot | EventKind::Pulse | EventKind::Custom(_) => {
            decisions.push(decide_routing(input.cfg, input.graph, ev));
        }
    }

    TickResult { decisions }
}

fn decide_write_intent(
    cfg: &NervioConfig,
    ledger: &CommitmentLedger,
    ev: &Event,
) -> Decision {
    let cell = ev.from.as_str();
    if cfg.cell(cell).is_none() && cell != "human" && !cell.starts_with("hook:") {
        return Decision::new(
            &ev.id,
            Reflex::Reject {
                reason: format!("unknown cell `{cell}`"),
            },
            vec!["cell is not in nervio.toml".into()],
        );
    }

    if cell != "human" && !cell.starts_with("hook:") {
        let mut forbidden = Vec::new();
        for p in &ev.paths {
            if !cfg.cell_owns(cell, p) {
                forbidden.push(p.clone());
            }
        }
        if !forbidden.is_empty() {
            return Decision::new(
                &ev.id,
                Reflex::Reject {
                    reason: format!(
                        "cell `{cell}` does not own: {}",
                        forbidden.join(", ")
                    ),
                },
                vec!["ownership contract violated".into()],
            );
        }
    }

    if let Some(c) = ledger.conflict(cell, &ev.paths) {
        return Decision::new(
            &ev.id,
            Reflex::Reject {
                reason: format!(
                    "path conflict with open commitment {} by {}",
                    c.id, c.cell
                ),
            },
            vec!["commitment layer blocked the write".into()],
        );
    }

    Decision::new(
        &ev.id,
        Reflex::Admit {
            cell: cell.to_string(),
            files: ev.paths.clone(),
        },
        vec!["ownership clear, no open commitment conflict".into()],
    )
}

fn decide_routing(cfg: &NervioConfig, graph: &Graph, ev: &Event) -> Decision {
    let report = classify(graph, cfg);
    match report.coupling {
        Coupling::Coupled => {
            let tasks: Vec<String> = report.clusters.iter().flatten().cloned().collect();
            Decision::new(
                &ev.id,
                Reflex::Serialize {
                    reason: report
                        .reasons
                        .first()
                        .cloned()
                        .unwrap_or_else(|| "coupled live work".into()),
                    tasks,
                },
                report.reasons,
            )
        }
        Coupling::Independent => {
            let live = graph.open_nodes();
            if live.len() <= 1 {
                return Decision::new(
                    &ev.id,
                    Reflex::Hold {
                        why: "not enough independent live work to fan out".into(),
                    },
                    report.reasons,
                );
            }
            let mut cells: Vec<String> = live.iter().filter_map(|n| n.owner.clone()).collect();
            cells.sort();
            cells.dedup();
            if cells.is_empty() {
                cells = vec!["implementer".into()];
            }
            let tasks: Vec<String> = live.iter().map(|n| n.id.clone()).collect();
            let n = cells.len().min(cfg.medulla.max_parallel);
            let cells = cells.into_iter().take(n).collect();
            Decision::new(
                &ev.id,
                Reflex::Parallelize {
                    cells,
                    tasks,
                    worktrees: cfg.medulla.worktrees,
                },
                report.reasons,
            )
        }
    }
}

fn decide_predict(cfg: &NervioConfig, graph: &Graph, ev: &Event) -> Decision {
    // Minimal deterministic predictor: prefer finishing blocked/review work,
    // then open work with fewest dependencies, penalize wide path surfaces.
    let mut moves = Vec::new();
    for n in &graph.nodes {
        if matches!(n.status, Status::Done | Status::Cancelled) {
            continue;
        }
        let dep_penalty = n.depends_on.len() as f64;
        let surface = n.paths.len() as f64;
        let ship = match n.status {
            Status::Review => 0.8,
            Status::Blocked => 0.3,
            Status::Doing => 0.6,
            Status::Claimed => 0.5,
            Status::Open => 0.4,
            _ => 0.0,
        };
        let debt = (1.0 / (1.0 + surface)).min(1.0);
        let rework = (1.0 / (1.0 + dep_penalty)).min(1.0);
        let risk = if n.invariants.is_empty() { 0.4 } else { 0.7 };
        let score = cfg.growth.ship * ship
            + cfg.growth.debt * debt
            + cfg.growth.rework * rework
            + cfg.growth.risk * risk;
        moves.push(GrowthMove {
            title: format!("{} {}", n.id, n.title),
            score,
            debt,
            ship,
            rework,
            risk,
            note: n.note.clone(),
        });
    }
    moves.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    moves.truncate(5);
    Decision::new(
        &ev.id,
        Reflex::Predict { moves },
        vec!["ranked remaining graph nodes by growth weights".into()],
    )
}

pub fn append_decisions(path: &Path, decisions: &[Decision]) -> Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut f = OpenOptions::new().create(true).append(true).open(path)?;
    for d in decisions {
        let mut line = d.to_json();
        line.push('\n');
        f.write_all(line.as_bytes())?;
    }
    Ok(())
}

pub fn render_decisions_md(decisions: &[Decision]) -> String {
    let mut out = String::new();
    for d in decisions {
        out.push_str(&format!(
            "- `{}` @ {} → {}\n",
            d.event_id,
            d.ts,
            brief(&d.reflex)
        ));
        for r in &d.reasons {
            out.push_str(&format!("  - {r}\n"));
        }
    }
    out
}

fn brief(r: &Reflex) -> String {
    match r {
        Reflex::Admit { cell, files } => format!("ADMIT {cell} {:?}", files),
        Reflex::Serialize { reason, tasks } => format!("SERIALIZE {reason} {tasks:?}"),
        Reflex::Parallelize {
            cells,
            tasks,
            worktrees,
        } => format!("PARALLELIZE cells={cells:?} tasks={tasks:?} worktrees={worktrees}"),
        Reflex::Reject { reason } => format!("REJECT {reason}"),
        Reflex::Revert { to } => format!("REVERT {to}"),
        Reflex::Consensus { topic, .. } => format!("CONSENSUS {topic}"),
        Reflex::Escalate { why } => format!("ESCALATE {why}"),
        Reflex::Predict { moves } => {
            let top = moves
                .first()
                .map(|m| format!("{} ({:.2})", m.title, m.score))
                .unwrap_or_else(|| "none".into());
            format!("PREDICT {top}")
        }
        Reflex::Hold { why } => format!("HOLD {why}"),
    }
}

/// Mark a graph node done only if the caller says verify passed.
/// The medulla does not run the commands (device/CI does). It only gates state.
pub fn gate_done(graph: &mut Graph, task: &str, verify_ok: bool) -> Reflex {
    if !verify_ok {
        return Reflex::Reject {
            reason: format!("verify gate failed for {task}"),
        };
    }
    match graph.get_mut(task) {
        Some(n) => {
            n.status = Status::Done;
            n.updated = Some(crate::time::now_rfc3339());
            Reflex::Hold {
                why: format!("{task} marked done"),
            }
        }
        None => Reflex::Reject {
            reason: format!("unknown task {task}"),
        },
    }
}
