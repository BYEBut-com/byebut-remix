//! Worktree Isolation — aislamiento determinista por `git worktree` para tickets.
//!
//! Permite ejecutar tickets mutantes en paralelo sin contaminar el working tree
//! principal ni pisarse entre workers. El merge final queda estrictamente gated:
//! solo se habilita cuando `TicketState::Completed` y se delega a `GitAgent`.

use crate::ticket_fsm::{Ticket, TicketState};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// Plan de aislamiento de un ticket en un `git worktree` efímero.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WorktreeSpec {
    pub ticket_id: String,
    pub branch: String,
    pub path: PathBuf,
    pub base_ref: String,
}

/// Solicitud estructurada de merge para delegar a `GitAgent`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MergeRequest {
    pub ticket_id: String,
    pub source_branch: String,
    pub target_branch: String,
    pub delegated_agent: String,
    pub requires_confirm: bool,
}

/// Error fail-closed del módulo de aislamiento.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum WorktreeError {
    InvalidTicketId(String),
    MergeNotAllowed { state: TicketState },
}

impl std::fmt::Display for WorktreeError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            WorktreeError::InvalidTicketId(id) => {
                write!(f, "ticket_id inválido para worktree: {}", id)
            }
            WorktreeError::MergeNotAllowed { state } => {
                write!(f, "merge bloqueado: ticket en estado {} (requiere completed)", state)
            }
        }
    }
}

impl std::error::Error for WorktreeError {}

/// Sanitiza `ticket_id` para evitar path traversal y nombres de rama inválidos.
pub fn sanitize_ticket_id(raw: &str) -> Result<String, WorktreeError> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if cleaned.is_empty() || cleaned.contains("..") {
        return Err(WorktreeError::InvalidTicketId(raw.to_string()));
    }
    Ok(cleaned)
}

impl WorktreeSpec {
    /// Construye un `WorktreeSpec` determinista bajo `worktree_root`.
    pub fn build(
        ticket_id: &str,
        worktree_root: &Path,
        base_ref: impl Into<String>,
    ) -> Result<Self, WorktreeError> {
        let safe_id = sanitize_ticket_id(ticket_id)?;
        Ok(Self {
            ticket_id: safe_id.clone(),
            branch: format!("ticket/{}", safe_id),
            path: worktree_root.join(&safe_id),
            base_ref: base_ref.into(),
        })
    }

    /// Argumentos deterministas para `git worktree add`.
    pub fn git_add_args(&self) -> Vec<String> {
        vec![
            "worktree".into(),
            "add".into(),
            "-b".into(),
            self.branch.clone(),
            self.path.to_string_lossy().to_string(),
            self.base_ref.clone(),
        ]
    }

    /// Argumentos deterministas para `git worktree remove`.
    pub fn git_remove_args(&self, force: bool) -> Vec<String> {
        let mut args = vec!["worktree".into(), "remove".into()];
        if force {
            args.push("--force".into());
        }
        args.push(self.path.to_string_lossy().to_string());
        args
    }

    /// Construye una solicitud de merge solo si el ticket ya pasó todos los
    /// `done_when` (`TicketState::Completed`). Siempre delega a `GitAgent`.
    pub fn prepare_merge(
        &self,
        ticket: &Ticket,
        target_branch: impl Into<String>,
    ) -> Result<MergeRequest, WorktreeError> {
        if ticket.state != TicketState::Completed {
            return Err(WorktreeError::MergeNotAllowed {
                state: ticket.state,
            });
        }
        Ok(MergeRequest {
            ticket_id: ticket.id.clone(),
            source_branch: self.branch.clone(),
            target_branch: target_branch.into(),
            delegated_agent: "GitAgent".into(),
            requires_confirm: true,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ticket_fsm::{DoneWhen, DoneWhenKind};

    fn completed_ticket() -> Ticket {
        let mut t = Ticket::new(
            "t-42",
            "test",
            "code",
            true,
            vec!["src/lib.rs".into()],
            'B',
            2,
            vec![DoneWhen {
                id: "t".into(),
                kind: DoneWhenKind::CargoTest,
                target: "worktree_isolation".into(),
                required: true,
            }],
        );
        t.transition(TicketState::Gated, "ok").unwrap();
        t.transition(TicketState::ContextPacked, "ok").unwrap();
        t.set_context_hash("h1").unwrap();
        t.transition(TicketState::Dispatched, "ok").unwrap();
        t.transition(TicketState::Verifying, "ok").unwrap();
        t.resolve_verification(&[(true, "ok")]).unwrap();
        t
    }

    #[test]
    fn sanitizes_ticket_id_and_builds_deterministic_spec() {
        let spec = WorktreeSpec::build("../t-42/evil", Path::new(".worktrees"), "main").unwrap();
        assert_eq!(spec.ticket_id, "t-42evil");
        assert_eq!(spec.branch, "ticket/t-42evil");
        assert_eq!(spec.path, Path::new(".worktrees").join("t-42evil"));
    }

    #[test]
    fn rejects_empty_ticket_id() {
        assert!(WorktreeSpec::build("///", Path::new(".worktrees"), "HEAD").is_err());
    }

    #[test]
    fn builds_git_worktree_add_and_remove_args() {
        let spec = WorktreeSpec::build("t-42", Path::new(".worktrees"), "HEAD").unwrap();
        let add = spec.git_add_args();
        assert_eq!(add[0..3], ["worktree", "add", "-b"]);
        assert_eq!(add[3], "ticket/t-42");

        let rm = spec.git_remove_args(true);
        assert_eq!(rm[0..3], ["worktree", "remove", "--force"]);
    }

    #[test]
    fn merge_gate_requires_completed_state_and_git_agent() {
        let spec = WorktreeSpec::build("t-42", Path::new(".worktrees"), "HEAD").unwrap();

        let pending = Ticket::new("t-42", "test", "code", true, vec!["src/lib.rs".into()], 'B', 1, vec![]);
        assert_eq!(
            spec.prepare_merge(&pending, "main").unwrap_err(),
            WorktreeError::MergeNotAllowed {
                state: TicketState::Queued
            }
        );

        let done = completed_ticket();
        let req = spec.prepare_merge(&done, "main").unwrap();
        assert_eq!(req.delegated_agent, "GitAgent");
        assert!(req.requires_confirm);
        assert_eq!(req.source_branch, "ticket/t-42");
        assert_eq!(req.target_branch, "main");
    }
}
