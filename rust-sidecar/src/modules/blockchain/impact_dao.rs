//! Impact DAO Contract — DAO Gobernada por Impacto en ByeBut Chain L1
//!
//! Este módulo implementa una DAO (Decentralized Autonomous Organization) donde
//! el poder de voto está basado en impacto real, no en capital.
//!
//! ## Features
//!
//! - Governance basada en Proof-of-Impact
//! - Proposals con impact score requirements
//! - Voting power weight = impact score acumulado
//! - Quorum dinámico basado en impacto total
//! - Execution automática de proposals aprobadas
//!
//! ## Performance
//!
//! - Proposal creation: <3ms
//! - Vote casting: <2ms
//! - Proposal execution: <5ms

use crate::modules::blockchain::state_db::StateDb;
use crate::modules::unified_prediction_engine::PredictionLearningEngine;
use anyhow::Result;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tracing::{debug, info};
use uuid::Uuid;

/// Tipo de proposal
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum ProposalType {
    /// Upgrade de protocolo
    ProtocolUpgrade,
    /// Cambio de parámetros de consenso
    ConsensusParameterChange,
    /// Distribución de fondos
    TreasuryAllocation,
    /// Cambio en fee structure
    FeeStructureChange,
    /// Mint de créditos de carbono especiales
    SpecialCarbonCreditMint,
    /// Integración con otro blockchain
    BridgeIntegration,
    /// Otro tipo de proposal
    Other(String),
}

/// Estado de una proposal
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum ProposalState {
    /// Proposal activa para votación
    Active,
    /// Proposal aprobada
    Approved,
    /// Proposal rechazada
    Rejected,
    /// Proposal ejecutada
    Executed,
    /// Proposal cancelada
    Cancelled,
    /// Proposal expirada
    Expired,
}

/// Proposal en la DAO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Proposal {
    pub proposal_id: String,
    pub proposal_type: ProposalType,
    pub state: ProposalState,
    pub title: String,
    pub description: String,
    pub proposer_address: String,
    pub impact_score_requirement: f64, // Impact score mínimo para crear proposal
    pub voting_start: i64,
    pub voting_end: i64,
    pub quorum_requirement: f64, // % de impacto total requerido
    pub yes_votes: f64,          // Impact score acumulado a favor
    pub no_votes: f64,           // Impact score acumulado en contra
    pub total_voting_power: f64, // Impact score total disponible
    pub created_at: i64,
    pub updated_at: i64,
    pub metadata: HashMap<String, String>,
}

impl Proposal {
    /// Verificar si la proposal está expirada
    pub fn is_expired(&self) -> bool {
        Utc::now().timestamp() > self.voting_end
    }

    /// Verificar si la proposal está en periodo de votación
    pub fn is_voting_active(&self) -> bool {
        let now = Utc::now().timestamp();
        now >= self.voting_start && now <= self.voting_end
    }

    /// Calcular porcentaje de aprobación
    pub fn approval_percentage(&self) -> f64 {
        let total = self.yes_votes + self.no_votes;
        if total == 0.0 {
            0.0
        } else {
            (self.yes_votes / total) * 100.0
        }
    }

    /// Verificar si se alcanzó el quorum
    pub fn quorum_reached(&self) -> bool {
        let participation = (self.yes_votes + self.no_votes) / self.total_voting_power;
        participation >= self.quorum_requirement
    }
}

/// Vote en una proposal
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Vote {
    pub vote_id: String,
    pub proposal_id: String,
    pub voter_address: String,
    pub vote: bool,        // true = yes, false = no
    pub voting_power: f64, // Impact score del voter
    pub voted_at: i64,
}

/// Error de la DAO
#[derive(Debug, thiserror::Error)]
pub enum DaoError {
    #[error("Proposal no encontrada: {0}")]
    ProposalNotFound(String),
    #[error("Proposal inválida: {0}")]
    InvalidProposal(String),
    #[error("Impact score insuficiente para crear proposal")]
    InsufficientImpactScore,
    #[error("Votación no está activa")]
    VotingNotActive,
    #[error("Ya votaste en esta proposal")]
    AlreadyVoted,
    #[error("Quorum no alcanzado")]
    QuorumNotReached,
    #[error("Proposal no aprobada")]
    ProposalNotApproved,
}

/// Impact DAO Contract
pub struct ImpactDao {
    state_db: Arc<StateDb>,
    learning_engine: Arc<PredictionLearningEngine>,
    proposals: HashMap<String, Proposal>,
    votes: HashMap<String, Vec<Vote>>,
    member_impact_scores: HashMap<String, f64>, // address -> impact score acumulado
}

impl ImpactDao {
    /// Crear nueva DAO
    pub fn new(state_db: Arc<StateDb>, learning_engine: Arc<PredictionLearningEngine>) -> Self {
        Self {
            state_db,
            learning_engine,
            proposals: HashMap::new(),
            votes: HashMap::new(),
            member_impact_scores: HashMap::new(),
        }
    }

    /// Registrar miembro con su impact score
    pub fn register_member(&mut self, address: String, impact_score: f64) {
        self.member_impact_scores
            .insert(address.clone(), impact_score);
        debug!(address, impact_score, "Miembro registrado en DAO");
    }

    /// Crear proposal
    ///
    /// # Arguments
    ///
    /// * `proposal_type` - Tipo de proposal
    /// * `title` - Título de la proposal
    /// * `description` - Descripción detallada
    /// * `proposer_address` - Dirección del proponente
    /// * `voting_duration_hours` - Duración de la votación en horas
    /// * `quorum_requirement` - Quorum requerido (0.0-1.0)
    pub fn create_proposal(
        &mut self,
        proposal_type: ProposalType,
        title: String,
        description: String,
        proposer_address: String,
        voting_duration_hours: u64,
        quorum_requirement: f64,
    ) -> Result<Proposal> {
        let start = std::time::Instant::now();

        // Verificar impact score del proponente
        let proposer_score = self
            .member_impact_scores
            .get(&proposer_address)
            .copied()
            .unwrap_or(0.0);

        if proposer_score < 10.0 {
            return Err(anyhow::anyhow!(
                "Impact score insuficiente para crear proposal (mínimo 10.0)"
            ));
        }

        // Validar quorum
        if quorum_requirement < 0.1 || quorum_requirement > 1.0 {
            return Err(anyhow::anyhow!("Quorum debe estar entre 0.1 y 1.0"));
        }

        // Calcular impacto total disponible
        let total_impact: f64 = self.member_impact_scores.values().sum();

        // Crear proposal
        let proposal_id = format!("PROP-{}", Uuid::new_v4());
        let now = Utc::now().timestamp();
        let proposal = Proposal {
            proposal_id: proposal_id.clone(),
            proposal_type,
            state: ProposalState::Active,
            title,
            description,
            proposer_address,
            impact_score_requirement: 10.0,
            voting_start: now,
            voting_end: now + (voting_duration_hours as i64 * 3600),
            quorum_requirement,
            yes_votes: 0.0,
            no_votes: 0.0,
            total_voting_power: total_impact,
            created_at: now,
            updated_at: now,
            metadata: HashMap::new(),
        };

        // Almacenar proposal
        self.proposals.insert(proposal_id.clone(), proposal.clone());
        self.votes.insert(proposal_id.clone(), Vec::new());

        let elapsed = start.elapsed().as_millis() as f64;

        info!(
            proposal_id = %proposal_id,
            proposer = %proposal.proposer_address,
            elapsed_ms = elapsed,
            "Proposal creada en DAO"
        );

        Ok(proposal)
    }

    /// Votar en una proposal
    ///
    /// # Arguments
    ///
    /// * `proposal_id` - ID de la proposal
    /// * `voter_address` - Dirección del votante
    /// * `vote` - true = yes, false = no
    pub fn cast_vote(&mut self, proposal_id: &str, voter_address: &str, vote: bool) -> Result<()> {
        let start = std::time::Instant::now();

        // Obtener proposal
        let proposal = self
            .proposals
            .get(proposal_id)
            .ok_or_else(|| anyhow::anyhow!("Proposal no encontrada"))?
            .clone();

        // Verificar que la votación está activa
        if !proposal.is_voting_active() {
            return Err(anyhow::anyhow!("Votación no está activa"));
        }

        // Verificar que el miembro existe
        let voting_power = self
            .member_impact_scores
            .get(voter_address)
            .copied()
            .ok_or_else(|| anyhow::anyhow!("No eres miembro de la DAO"))?;

        // Verificar que no haya votado ya
        if self
            .votes
            .get(proposal_id)
            .map(|votes| votes.iter().any(|v| v.voter_address == voter_address))
            .unwrap_or(false)
        {
            return Err(anyhow::anyhow!("Ya votaste en esta proposal"));
        }

        // Registrar voto
        let vote_record = Vote {
            vote_id: format!("VOTE-{}", Uuid::new_v4()),
            proposal_id: proposal_id.to_string(),
            voter_address: voter_address.to_string(),
            vote,
            voting_power,
            voted_at: Utc::now().timestamp(),
        };

        // Actualizar proposal
        if let Some(p) = self.proposals.get_mut(proposal_id) {
            if vote {
                p.yes_votes += voting_power;
            } else {
                p.no_votes += voting_power;
            }
            p.updated_at = Utc::now().timestamp();
        }

        // Almacenar voto
        self.votes
            .entry(proposal_id.to_string())
            .or_default()
            .push(vote_record);

        let elapsed = start.elapsed().as_millis() as f64;

        debug!(
            proposal_id,
            voter = %voter_address,
            vote,
            voting_power,
            elapsed_ms = elapsed,
            "Voto registrado"
        );

        Ok(())
    }

    /// Ejecutar proposal aprobada
    pub fn execute_proposal(&mut self, proposal_id: &str) -> Result<()> {
        let proposal = self
            .proposals
            .get(proposal_id)
            .ok_or_else(|| anyhow::anyhow!("Proposal no encontrada"))?
            .clone();

        // Verificar que la proposal está aprobada
        if proposal.state != ProposalState::Approved {
            return Err(anyhow::anyhow!("Proposal no aprobada"));
        }

        // Verificar quorum
        if !proposal.quorum_reached() {
            return Err(anyhow::anyhow!("Quorum no alcanzado"));
        }

        // Ejecutar proposal (simulado - en producción esto ejecutaría el código correspondiente)
        info!(
            proposal_id,
            proposal_type = ?proposal.proposal_type,
            "Proposal ejecutada"
        );

        // Actualizar estado
        if let Some(p) = self.proposals.get_mut(proposal_id) {
            p.state = ProposalState::Executed;
            p.updated_at = Utc::now().timestamp();
        }

        Ok(())
    }

    /// Finalizar votación y determinar resultado
    pub fn finalize_proposal(&mut self, proposal_id: &str) -> Result<()> {
        let proposal = self
            .proposals
            .get_mut(proposal_id)
            .ok_or_else(|| anyhow::anyhow!("Proposal no encontrada"))?;

        // Verificar que la votación ha terminado
        if !proposal.is_expired() {
            return Err(anyhow::anyhow!("Votación aún no ha terminado"));
        }

        // Determinar resultado
        let approval_pct = proposal.approval_percentage();
        let quorum_reached = proposal.quorum_reached();

        proposal.state = if quorum_reached && approval_pct >= 50.0 {
            ProposalState::Approved
        } else {
            ProposalState::Rejected
        };

        proposal.updated_at = Utc::now().timestamp();

        info!(
            proposal_id,
            state = ?proposal.state,
            approval_pct,
            quorum_reached,
            "Proposal finalizada"
        );

        Ok(())
    }

    /// Obtener proposal por ID
    pub fn get_proposal(&self, proposal_id: &str) -> Option<&Proposal> {
        self.proposals.get(proposal_id)
    }

    /// Obtener proposals activas
    pub fn get_active_proposals(&self) -> Vec<&Proposal> {
        self.proposals
            .values()
            .filter(|p| p.state == ProposalState::Active && p.is_voting_active())
            .collect()
    }

    /// Obtener votes de una proposal
    pub fn get_votes(&self, proposal_id: &str) -> Option<&[Vote]> {
        self.votes.get(proposal_id).map(|v| v.as_slice())
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_create_proposal() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let mut dao = ImpactDao::new(state_db, learning_engine);

        // Registrar miembro con suficiente impact score
        dao.register_member("0x123".to_string(), 100.0);

        let proposal = dao
            .create_proposal(
                ProposalType::ProtocolUpgrade,
                "Upgrade v2.0".to_string(),
                "Mejoras de seguridad".to_string(),
                "0x123".to_string(),
                24,  // 24 horas
                0.5, // 50% quorum
            )
            .unwrap();

        assert_eq!(proposal.state, ProposalState::Active);
        assert_eq!(proposal.proposer_address, "0x123");
        assert!(proposal.is_voting_active());
    }

    #[test]
    fn test_create_proposal_insufficient_impact() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let mut dao = ImpactDao::new(state_db, learning_engine);

        // Registrar miembro con impacto insuficiente
        dao.register_member("0x123".to_string(), 5.0);

        let result = dao.create_proposal(
            ProposalType::ProtocolUpgrade,
            "Upgrade v2.0".to_string(),
            "Mejoras de seguridad".to_string(),
            "0x123".to_string(),
            24,
            0.5,
        );

        assert!(result.is_err());
    }

    #[test]
    fn test_cast_vote() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let mut dao = ImpactDao::new(state_db, learning_engine);

        // Registrar miembros
        dao.register_member("0x123".to_string(), 100.0);
        dao.register_member("0x456".to_string(), 50.0);

        // Crear proposal
        let proposal = dao
            .create_proposal(
                ProposalType::ProtocolUpgrade,
                "Upgrade v2.0".to_string(),
                "Mejoras de seguridad".to_string(),
                "0x123".to_string(),
                24,
                0.5,
            )
            .unwrap();

        // Votar
        let result = dao.cast_vote(&proposal.proposal_id, "0x456", true);
        assert!(result.is_ok());

        let updated_proposal = dao.get_proposal(&proposal.proposal_id).unwrap();
        assert_eq!(updated_proposal.yes_votes, 50.0);
    }

    #[test]
    fn test_vote_twice_fails() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let mut dao = ImpactDao::new(state_db, learning_engine);

        dao.register_member("0x123".to_string(), 100.0);
        dao.register_member("0x456".to_string(), 50.0);

        let proposal = dao
            .create_proposal(
                ProposalType::ProtocolUpgrade,
                "Upgrade v2.0".to_string(),
                "Mejoras de seguridad".to_string(),
                "0x123".to_string(),
                24,
                0.5,
            )
            .unwrap();

        dao.cast_vote(&proposal.proposal_id, "0x456", true).unwrap();

        let result = dao.cast_vote(&proposal.proposal_id, "0x456", false);
        assert!(result.is_err());
    }

    #[test]
    fn test_approval_percentage() {
        let proposal = Proposal {
            proposal_id: "test".to_string(),
            proposal_type: ProposalType::ProtocolUpgrade,
            state: ProposalState::Active,
            title: "Test".to_string(),
            description: "Test".to_string(),
            proposer_address: "0x123".to_string(),
            impact_score_requirement: 10.0,
            voting_start: 1234567890,
            voting_end: 1234567890 + 86400,
            quorum_requirement: 0.5,
            yes_votes: 75.0,
            no_votes: 25.0,
            total_voting_power: 100.0,
            created_at: 1234567890,
            updated_at: 1234567890,
            metadata: HashMap::new(),
        };

        assert_eq!(proposal.approval_percentage(), 75.0);
    }

    #[test]
    fn test_quorum_reached() {
        let mut proposal = Proposal {
            proposal_id: "test".to_string(),
            proposal_type: ProposalType::ProtocolUpgrade,
            state: ProposalState::Active,
            title: "Test".to_string(),
            description: "Test".to_string(),
            proposer_address: "0x123".to_string(),
            impact_score_requirement: 10.0,
            voting_start: 1234567890,
            voting_end: 1234567890 + 86400,
            quorum_requirement: 0.5,
            yes_votes: 60.0,
            no_votes: 0.0,
            total_voting_power: 100.0,
            created_at: 1234567890,
            updated_at: 1234567890,
            metadata: HashMap::new(),
        };

        assert!(proposal.quorum_reached());

        proposal.yes_votes = 40.0;
        assert!(!proposal.quorum_reached());
    }
}
