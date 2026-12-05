use crate::time::now_rfc3339;
use crate::val::{strings, to_json_pretty, Val};

#[derive(Debug, Clone)]
pub struct Decision {
    pub event_id: String,
    pub ts: String,
    pub reflex: Reflex,
    pub reasons: Vec<String>,
}

#[derive(Debug, Clone)]
pub enum Reflex {
    Admit {
        cell: String,
        files: Vec<String>,
    },
    Serialize {
        reason: String,
        tasks: Vec<String>,
    },
    Parallelize {
        cells: Vec<String>,
        tasks: Vec<String>,
        worktrees: bool,
    },
    Reject {
        reason: String,
    },
    Revert {
        to: String,
    },
    Consensus {
        quorum: u8,
        topic: String,
        cells: Vec<String>,
    },
    Escalate {
        why: String,
    },
    Predict {
        moves: Vec<GrowthMove>,
    },
    Hold {
        why: String,
    },
}

#[derive(Debug, Clone)]
pub struct GrowthMove {
    pub title: String,
    pub score: f64,
    pub debt: f64,
    pub ship: f64,
    pub rework: f64,
    pub risk: f64,
    pub note: Option<String>,
}

impl Decision {
    pub fn new(event_id: impl Into<String>, reflex: Reflex, reasons: Vec<String>) -> Self {
        Self {
            event_id: event_id.into(),
            ts: now_rfc3339(),
            reflex,
            reasons,
        }
    }
}

impl Reflex {
    /// Nombre corto y estable del reflejo (para `body.last_reflex` y logs).
    pub fn kind(&self) -> &'static str {
        match self {
            Reflex::Admit { .. } => "admit",
            Reflex::Serialize { .. } => "serialize",
            Reflex::Parallelize { .. } => "parallelize",
            Reflex::Reject { .. } => "reject",
            Reflex::Revert { .. } => "revert",
            Reflex::Consensus { .. } => "consensus",
            Reflex::Escalate { .. } => "escalate",
            Reflex::Predict { .. } => "predict",
            Reflex::Hold { .. } => "hold",
        }
    }

    pub fn to_val(&self) -> Val {
        let mut o = Val::obj();
        match self {
            Reflex::Admit { cell, files } => {
                o.put("kind", "admit".into());
                o.put("cell", cell.as_str().into());
                o.put("files", strings(files));
            }
            Reflex::Serialize { reason, tasks } => {
                o.put("kind", "serialize".into());
                o.put("reason", reason.as_str().into());
                o.put("tasks", strings(tasks));
            }
            Reflex::Parallelize {
                cells,
                tasks,
                worktrees,
            } => {
                o.put("kind", "parallelize".into());
                o.put("cells", strings(cells));
                o.put("tasks", strings(tasks));
                o.put("worktrees", (*worktrees).into());
            }
            Reflex::Reject { reason } => {
                o.put("kind", "reject".into());
                o.put("reason", reason.as_str().into());
            }
            Reflex::Revert { to } => {
                o.put("kind", "revert".into());
                o.put("to", to.as_str().into());
            }
            Reflex::Consensus {
                quorum,
                topic,
                cells,
            } => {
                o.put("kind", "consensus".into());
                o.put("quorum", (*quorum).into());
                o.put("topic", topic.as_str().into());
                o.put("cells", strings(cells));
            }
            Reflex::Escalate { why } => {
                o.put("kind", "escalate".into());
                o.put("why", why.as_str().into());
            }
            Reflex::Predict { moves } => {
                o.put("kind", "predict".into());
                let arr = moves
                    .iter()
                    .map(|m| {
                        let mut x = Val::obj();
                        x.put("title", m.title.as_str().into());
                        x.put("score", m.score.into());
                        x.put("debt", m.debt.into());
                        x.put("ship", m.ship.into());
                        x.put("rework", m.rework.into());
                        x.put("risk", m.risk.into());
                        x
                    })
                    .collect();
                o.put("moves", Val::Arr(arr));
            }
            Reflex::Hold { why } => {
                o.put("kind", "hold".into());
                o.put("why", why.as_str().into());
            }
        }
        o
    }
    pub fn to_json(&self) -> String {
        to_json_pretty(&self.to_val(), 0, true)
    }
}

impl Decision {
    pub fn to_val(&self) -> Val {
        let mut o = Val::obj();
        o.put("event_id", self.event_id.as_str().into());
        o.put("ts", self.ts.as_str().into());
        o.put("reflex", self.reflex.to_val());
        o.put("reasons", strings(&self.reasons));
        o
    }
    pub fn to_json(&self) -> String {
        to_json_pretty(&self.to_val(), 0, false)
    }
}
