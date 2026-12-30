//! Ticket FSM — máquina de estados finita determinista (sin LLM) para
//! unidades de trabajo del harness de ByeBut.
//!
//! Conecta los conceptos de `event_reactor` (Router), `containment`
//! (kill-switch/budgets), `silicon` (routing 2D A–F) y
//! `rust-prediction-sidecar` (outcomes calibrados) bajo un único contrato
//! auditable y fail-closed.

use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::fmt;

/// Estado discreto de un Ticket en el harness determinista.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TicketState {
    Queued,
    Gated,
    ContextPacked,
    Dispatched,
    Verifying,
    Completed,
    Failed,
    Escalated,
    Halted,
}

impl fmt::Display for TicketState {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let s = match self {
            TicketState::Queued => "queued",
            TicketState::Gated => "gated",
            TicketState::ContextPacked => "context_packed",
            TicketState::Dispatched => "dispatched",
            TicketState::Verifying => "verifying",
            TicketState::Completed => "completed",
            TicketState::Failed => "failed",
            TicketState::Escalated => "escalated",
            TicketState::Halted => "halted",
        };
        write!(f, "{}", s)
    }
}

/// Tipo de verificación determinista requerida para cerrar un ticket.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DoneWhenKind {
    CargoTest,
    TypeCheck,
    DocsVerify,
    FileExists,
    DiffNonEmpty,
    CustomCommand,
}

/// Criterio verificable de finalización ("done when").
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DoneWhen {
    pub id: String,
    pub kind: DoneWhenKind,
    pub target: String,
    pub required: bool,
}

/// Registro append-only de una transición de estado.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TransitionRecord {
    pub ticket_id: String,
    pub from: TicketState,
    pub to: TicketState,
    pub reason: String,
    pub context_hash: Option<String>,
    pub timestamp: i64,
}

/// Error de transición (fail-closed).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TransitionError {
    InvalidTransition { from: TicketState, to: TicketState },
    MissingContextHash,
    MissingWritePaths,
    HaltedByContainment { reason: String },
    DuplicateContextHashRetry { hash: String },
}

impl fmt::Display for TransitionError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            TransitionError::InvalidTransition { from, to } => {
                write!(f, "transición inválida: {} -> {}", from, to)
            }
            TransitionError::MissingContextHash => {
                write!(f, "context_hash requerido antes de despachar")
            }
            TransitionError::MissingWritePaths => {
                write!(f, "write_paths requeridos para operación mutante")
            }
            TransitionError::HaltedByContainment { reason } => {
                write!(f, "detenido por containment: {}", reason)
            }
            TransitionError::DuplicateContextHashRetry { hash } => {
                write!(f, "retry con mismo context_hash ({}): escalar", hash)
            }
        }
    }
}

impl std::error::Error for TransitionError {}

/// Unidad de trabajo del harness kernel.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Ticket {
    pub id: String,
    pub source: String,
    pub domain: String,
    pub is_mutating: bool,
    pub write_paths: Vec<String>,
    pub required_grade: char,
    pub state: TicketState,
    pub attempt: u8,
    pub max_attempts: u8,
    pub done_when: Vec<DoneWhen>,
    pub context_hash: Option<String>,
    pub last_retry_hash: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    pub history: Vec<TransitionRecord>,
}

impl Ticket {
    pub fn new(
        id: impl Into<String>,
        source: impl Into<String>,
        domain: impl Into<String>,
        is_mutating: bool,
        write_paths: Vec<String>,
        required_grade: char,
        max_attempts: u8,
        done_when: Vec<DoneWhen>,
    ) -> Self {
        let now = Utc::now().timestamp();
        Self {
            id: id.into(),
            source: source.into(),
            domain: domain.into(),
            is_mutating,
            write_paths,
            required_grade,
            state: TicketState::Queued,
            attempt: 0,
            max_attempts: max_attempts.max(1),
            done_when,
            context_hash: None,
            last_retry_hash: None,
            created_at: now,
            updated_at: now,
            history: Vec::new(),
        }
    }

    /// Verifica si la transición está permitida por la FSM (fail-closed).
    pub fn is_valid_transition(from: TicketState, to: TicketState) -> bool {
        matches!(
            (from, to),
            (TicketState::Queued, TicketState::Gated)
                | (TicketState::Queued, TicketState::Halted)
                | (TicketState::Gated, TicketState::ContextPacked)
                | (TicketState::Gated, TicketState::Escalated)
                | (TicketState::Gated, TicketState::Halted)
                | (TicketState::ContextPacked, TicketState::Dispatched)
                | (TicketState::ContextPacked, TicketState::Escalated)
                | (TicketState::ContextPacked, TicketState::Halted)
                | (TicketState::Dispatched, TicketState::Verifying)
                | (TicketState::Dispatched, TicketState::Failed)
                | (TicketState::Dispatched, TicketState::Halted)
                | (TicketState::Verifying, TicketState::Completed)
                | (TicketState::Verifying, TicketState::Failed)
                | (TicketState::Verifying, TicketState::ContextPacked)
                | (TicketState::Verifying, TicketState::Escalated)
                | (TicketState::Escalated, TicketState::Gated)
                | (TicketState::Escalated, TicketState::Halted)
        )
    }

    /// Ejecuta una transición validada y registra el evento en `history`.
    pub fn transition(
        &mut self,
        to: TicketState,
        reason: impl Into<String>,
    ) -> Result<TransitionRecord, TransitionError> {
        let from = self.state;
        if !Self::is_valid_transition(from, to) {
            return Err(TransitionError::InvalidTransition { from, to });
        }

        if to == TicketState::Gated && self.is_mutating && self.write_paths.is_empty() {
            return Err(TransitionError::MissingWritePaths);
        }

        if to == TicketState::Dispatched {
            if self.context_hash.is_none() {
                return Err(TransitionError::MissingContextHash);
            }
            self.attempt = self.attempt.saturating_add(1);
        }

        let now = Utc::now().timestamp();
        let rec = TransitionRecord {
            ticket_id: self.id.clone(),
            from,
            to,
            reason: reason.into(),
            context_hash: self.context_hash.clone(),
            timestamp: now,
        };
        self.state = to;
        self.updated_at = now;
        self.history.push(rec.clone());
        Ok(rec)
    }

    /// Registra un `context_hash` nuevo antes de despachar.
    /// Si es un retry y el hash coincide con el intento anterior, escala
    /// para evitar loops idénticos sin progreso.
    pub fn set_context_hash(&mut self, hash: impl Into<String>) -> Result<(), TransitionError> {
        let new_hash = hash.into();
        if let Some(prev) = &self.last_retry_hash {
            if prev == &new_hash {
                let _ = self.transition(
                    TicketState::Escalated,
                    "duplicate context_hash on retry",
                );
                return Err(TransitionError::DuplicateContextHashRetry { hash: new_hash });
            }
        }
        self.last_retry_hash = self.context_hash.clone();
        self.context_hash = Some(new_hash);
        Ok(())
    }

    /// Evalúa el resultado de `Verifying` de forma determinista.
    /// `required_results`: lista de `(passed, description)` de los `done_when` requeridos.
    pub fn resolve_verification(
        &mut self,
        required_results: &[(bool, &str)],
    ) -> Result<TicketState, TransitionError> {
        let all_ok = required_results.iter().all(|(ok, _)| *ok);
        if all_ok {
            self.transition(TicketState::Completed, "all required done_when passed")?;
            return Ok(TicketState::Completed);
        }

        if self.attempt < self.max_attempts {
            self.transition(TicketState::ContextPacked, "done_when failed; retrying")?;
            return Ok(TicketState::ContextPacked);
        }

        self.transition(TicketState::Failed, "done_when failed; max_attempts reached")?;
        Ok(TicketState::Failed)
    }

    /// Corta el ticket si containment está en halt.
    pub fn halt(&mut self, reason: impl Into<String>) -> Result<(), TransitionError> {
        let r = reason.into();
        self.transition(TicketState::Halted, r.clone())?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_ticket(is_mutating: bool, write_paths: Vec<String>) -> Ticket {
        Ticket::new(
            "t-001",
            "event_reactor:spec.candidate",
            "code",
            is_mutating,
            write_paths,
            'B',
            2,
            vec![DoneWhen {
                id: "cargo-test".into(),
                kind: DoneWhenKind::CargoTest,
                target: "ticket_fsm".into(),
                required: true,
            }],
        )
    }

    #[test]
    fn happy_path_completes_ticket() {
        let mut t = sample_ticket(true, vec!["src/ticket_fsm.rs".into()]);
        assert!(t.transition(TicketState::Gated, "gate ok").is_ok());
        assert!(t.transition(TicketState::ContextPacked, "packed").is_ok());
        assert!(t.set_context_hash("abc123").is_ok());
        assert!(t.transition(TicketState::Dispatched, "sent").is_ok());
        assert!(t.transition(TicketState::Verifying, "running checks").is_ok());
        let final_state = t.resolve_verification(&[(true, "cargo test ok")]).unwrap();
        assert_eq!(final_state, TicketState::Completed);
        assert_eq!(t.attempt, 1);
        assert_eq!(t.history.len(), 5);
    }

    #[test]
    fn invalid_transition_is_rejected() {
        let mut t = sample_ticket(false, vec![]);
        let err = t.transition(TicketState::Completed, "skip").unwrap_err();
        assert_eq!(
            err,
            TransitionError::InvalidTransition {
                from: TicketState::Queued,
                to: TicketState::Completed
            }
        );
    }

    #[test]
    fn mutating_ticket_without_write_paths_fails_closed() {
        let mut t = sample_ticket(true, vec![]);
        let err = t.transition(TicketState::Gated, "try gate").unwrap_err();
        assert_eq!(err, TransitionError::MissingWritePaths);
    }

    #[test]
    fn dispatch_requires_context_hash() {
        let mut t = sample_ticket(false, vec![]);
        t.transition(TicketState::Gated, "ok").unwrap();
        t.transition(TicketState::ContextPacked, "ok").unwrap();
        let err = t.transition(TicketState::Dispatched, "no hash").unwrap_err();
        assert_eq!(err, TransitionError::MissingContextHash);
    }

    #[test]
    fn duplicate_context_hash_on_retry_escalates() {
        let mut t = sample_ticket(false, vec![]);
        t.transition(TicketState::Gated, "ok").unwrap();
        t.transition(TicketState::ContextPacked, "ok").unwrap();
        t.set_context_hash("hash-v1").unwrap();
        t.transition(TicketState::Dispatched, "attempt 1").unwrap();
        t.transition(TicketState::Verifying, "verify 1").unwrap();
        let next = t.resolve_verification(&[(false, "test failed")]).unwrap();
        assert_eq!(next, TicketState::ContextPacked);

        // Simulamos un packer que no cambió el hash previo -> escala
        t.last_retry_hash = Some("hash-v1".into());
        let err = t.set_context_hash("hash-v1").unwrap_err();
        assert_eq!(
            err,
            TransitionError::DuplicateContextHashRetry {
                hash: "hash-v1".into()
            }
        );
        assert_eq!(t.state, TicketState::Escalated);
    }

    #[test]
    fn halted_blocks_further_transitions() {
        let mut t = sample_ticket(false, vec![]);
        t.halt("containment tripped").unwrap();
        assert_eq!(t.state, TicketState::Halted);
        assert!(t.transition(TicketState::Gated, "try resume").is_err());
    }
}
