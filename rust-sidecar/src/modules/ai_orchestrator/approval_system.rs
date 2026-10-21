//! Approval System — Control Semi-Autónomo con Aprobación Humana
//!
//! Permite que las acciones con impacto o criticidad pasen a una cola
//! de revisión para que el humano las apruebe o rechace antes de la ejecución.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::RwLock;
use uuid::Uuid;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum ApprovalStatus {
    Pending,
    Approved,
    Rejected,
    Executed,
    Expired,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApprovalAction {
    pub id: String,
    pub title: String,
    pub description: String,
    pub domain: String,
    pub risk_level: String, // "low", "medium", "high", "critical"
    pub payload: serde_json::Value,
    pub status: ApprovalStatus,
    pub created_at: DateTime<Utc>,
    pub reviewed_at: Option<DateTime<Utc>>,
    pub reviewed_by: Option<String>,
}

pub struct ApprovalQueue {
    items: RwLock<HashMap<String, ApprovalAction>>,
}

impl Default for ApprovalQueue {
    fn default() -> Self {
        Self::new()
    }
}

impl ApprovalQueue {
    pub fn new() -> Self {
        Self {
            items: RwLock::new(HashMap::new()),
        }
    }

    /// Encola una acción que requiere aprobación humana
    pub fn enqueue(
        &self,
        title: String,
        description: String,
        domain: String,
        risk_level: String,
        payload: serde_json::Value,
    ) -> String {
        let id = Uuid::new_v4().to_string();
        let action = ApprovalAction {
            id: id.clone(),
            title,
            description,
            domain,
            risk_level,
            payload,
            status: ApprovalStatus::Pending,
            created_at: Utc::now(),
            reviewed_at: None,
            reviewed_by: None,
        };

        if let Ok(mut lock) = self.items.write() {
            lock.insert(id.clone(), action);
        }

        id
    }

    /// Obtiene las acciones pendientes de aprobación
    pub fn list_pending(&self) -> Vec<ApprovalAction> {
        if let Ok(lock) = self.items.read() {
            lock.values()
                .filter(|a| a.status == ApprovalStatus::Pending)
                .cloned()
                .collect()
        } else {
            Vec::new()
        }
    }

    /// Resuelve una acción (aprobar o rechazar)
    pub fn resolve(&self, id: &str, approve: bool, reviewer: &str) -> Option<ApprovalAction> {
        if let Ok(mut lock) = self.items.write() {
            if let Some(action) = lock.get_mut(id) {
                action.status = if approve {
                    ApprovalStatus::Approved
                } else {
                    ApprovalStatus::Rejected
                };
                action.reviewed_at = Some(Utc::now());
                action.reviewed_by = Some(reviewer.to_string());
                return Some(action.clone());
            }
        }
        None
    }

    /// Marca una acción aprobada como ejecutada
    pub fn mark_executed(&self, id: &str) -> bool {
        if let Ok(mut lock) = self.items.write() {
            if let Some(action) = lock.get_mut(id) {
                if action.status == ApprovalStatus::Approved {
                    action.status = ApprovalStatus::Executed;
                    return true;
                }
            }
        }
        false
    }
}
