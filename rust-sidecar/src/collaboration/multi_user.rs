//! Multi-User Collaboration
//!
//! This module enables multiple humans to collaborate with the same brain agent.
//! Supports real-time collaboration, session management, and shared knowledge access.

use crate::error::Result;
use crate::interactive::dialogue_manager::DialogueManager;
use crate::knowledge::unified_knowledge_base::UnifiedKnowledgeBase;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Collaboration session
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CollaborationSession {
    pub session_id: String,
    pub participants: Vec<Participant>,
    pub shared_context: SharedContext,
    pub messages: Vec<CollaborationMessage>,
    pub shared_tasks: Vec<SharedTask>,
    pub created_at: String,
    pub last_activity: String,
}

/// Participant
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Participant {
    pub user_id: String,
    pub username: String,
    pub role: ParticipantRole,
    pub joined_at: String,
    pub is_active: bool,
    pub permissions: ParticipantPermissions,
}

/// Participant role
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ParticipantRole {
    Owner,
    Admin,
    Moderator,
    Contributor,
    Viewer,
}

/// Participant permissions
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParticipantPermissions {
    pub can_modify_knowledge: bool,
    pub can_execute_tasks: bool,
    pub can_validate_actions: bool,
    pub can_invite_participants: bool,
    pub can_manage_session: bool,
}

/// Shared context
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SharedContext {
    pub project_focus: String,
    pub active_tasks: Vec<String>,
    pub shared_goals: Vec<String>,
    pub collaboration_rules: Vec<String>,
}

/// Collaboration message
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CollaborationMessage {
    pub message_id: String,
    pub sender_user_id: String,
    pub content: String,
    pub message_type: MessageType,
    pub timestamp: String,
    pub mentions: Vec<String>,
    pub reactions: Vec<MessageReaction>,
}

/// Message type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum MessageType {
    Text,
    BrainResponse,
    TaskAssignment,
    ValidationRequest,
    SystemNotification,
}

/// Message reaction
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageReaction {
    pub user_id: String,
    pub emoji: String,
    pub timestamp: String,
}

/// Shared task
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SharedTask {
    pub task_id: String,
    pub title: String,
    pub description: String,
    pub assigned_to: Vec<String>,
    pub status: TaskStatus,
    pub created_by: String,
    pub created_at: String,
    pub due_date: Option<String>,
}

/// Task status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TaskStatus {
    Pending,
    InProgress,
    Completed,
    Blocked,
    Cancelled,
}

/// Multi-User Collaboration Manager
pub struct MultiUserCollaborationManager {
    dialogue_manager: Arc<DialogueManager>,
    active_sessions: Arc<RwLock<HashMap<String, CollaborationSession>>>,
    user_sessions: Arc<RwLock<HashMap<String, Vec<String>>>>, // user_id -> session_ids
    knowledge_base: Arc<RwLock<UnifiedKnowledgeBase>>,
}

impl MultiUserCollaborationManager {
    pub fn new(
        dialogue_manager: Arc<DialogueManager>,
        knowledge_base: Arc<RwLock<UnifiedKnowledgeBase>>,
    ) -> Self {
        Self {
            dialogue_manager,
            active_sessions: Arc::new(RwLock::new(HashMap::new())),
            user_sessions: Arc::new(RwLock::new(HashMap::new())),
            knowledge_base,
        }
    }

    /// Create collaboration session
    pub async fn create_session(
        &self,
        owner_user_id: String,
        owner_username: String,
        project_focus: String,
    ) -> Result<String> {
        let session_id = format!("collab-{}", uuid::Uuid::new_v4());

        let session = CollaborationSession {
            session_id: session_id.clone(),
            participants: vec![Participant {
                user_id: owner_user_id.clone(),
                username: owner_username.clone(),
                role: ParticipantRole::Owner,
                joined_at: chrono::Utc::now().to_rfc3339(),
                is_active: true,
                permissions: ParticipantPermissions {
                    can_modify_knowledge: true,
                    can_execute_tasks: true,
                    can_validate_actions: true,
                    can_invite_participants: true,
                    can_manage_session: true,
                },
            }],
            shared_context: SharedContext {
                project_focus,
                active_tasks: Vec::new(),
                shared_goals: Vec::new(),
                collaboration_rules: vec![
                    "All decisions require majority approval".to_string(),
                    "Knowledge updates require validation".to_string(),
                ],
            },
            messages: Vec::new(),
            shared_tasks: Vec::new(),
            created_at: chrono::Utc::now().to_rfc3339(),
            last_activity: chrono::Utc::now().to_rfc3339(),
        };

        // Store session
        let mut sessions = self.active_sessions.write().await;
        sessions.insert(session_id.clone(), session);

        // Register user to session
        let mut user_sessions = self.user_sessions.write().await;
        user_sessions
            .entry(owner_user_id.clone())
            .or_insert_with(Vec::new)
            .push(session_id.clone());

        Ok(session_id)
    }

    /// Join existing session
    pub async fn join_session(
        &self,
        session_id: String,
        user_id: String,
        username: String,
    ) -> Result<()> {
        let mut sessions = self.active_sessions.write().await;

        if let Some(session) = sessions.get_mut(&session_id) {
            // Check if user already exists
            if session.participants.iter().any(|p| p.user_id == user_id) {
                return Ok(()); // Already in session
            }

            // Add participant
            session.participants.push(Participant {
                user_id: user_id.clone(),
                username: username.clone(),
                role: ParticipantRole::Contributor,
                joined_at: chrono::Utc::now().to_rfc3339(),
                is_active: true,
                permissions: ParticipantPermissions {
                    can_modify_knowledge: false,
                    can_execute_tasks: true,
                    can_validate_actions: true,
                    can_invite_participants: false,
                    can_manage_session: false,
                },
            });

            // Register user to session
            let mut user_sessions = self.user_sessions.write().await;
            user_sessions
                .entry(user_id.clone())
                .or_insert_with(Vec::new)
                .push(session_id.clone());

            // Add system notification
            session.messages.push(CollaborationMessage {
                message_id: format!("msg-{}", uuid::Uuid::new_v4()),
                sender_user_id: "system".to_string(),
                content: format!("{} joined the collaboration session", username),
                message_type: MessageType::SystemNotification,
                timestamp: chrono::Utc::now().to_rfc3339(),
                mentions: vec![],
                reactions: Vec::new(),
            });

            Ok(())
        } else {
            Err(crate::error::SidecarError::validation(
                "Session not found".to_string(),
            ))
        }
    }

    /// Send message to collaboration session
    pub async fn send_message(
        &self,
        session_id: String,
        user_id: String,
        content: String,
        message_type: MessageType,
    ) -> Result<CollaborationMessage> {
        let mut sessions = self.active_sessions.write().await;

        if let Some(session) = sessions.get_mut(&session_id) {
            // Verify user is in session
            if !session.participants.iter().any(|p| p.user_id == user_id) {
                return Err(crate::error::SidecarError::validation(
                    "User not in session".to_string(),
                ));
            }

            // Extract mentions
            let mentions = self.extract_mentions(&content);

            // Check if it's a text message before creating it
            let is_text_message = message_type == MessageType::Text;

            let message = CollaborationMessage {
                message_id: format!("msg-{}", uuid::Uuid::new_v4()),
                sender_user_id: user_id.clone(),
                content: content.clone(),
                message_type,
                timestamp: chrono::Utc::now().to_rfc3339(),
                mentions,
                reactions: Vec::new(),
            };

            session.messages.push(message.clone());
            session.last_activity = chrono::Utc::now().to_rfc3339();

            // If it's a text message, get brain response
            if is_text_message {
                drop(sessions); // Release lock before async call

                // Get brain response through dialogue manager
                let brain_response = self.dialogue_manager.send_message(content).await?;

                // Add brain response to session
                let mut sessions = self.active_sessions.write().await;
                if let Some(session) = sessions.get_mut(&session_id) {
                    session.messages.push(CollaborationMessage {
                        message_id: format!("msg-{}", uuid::Uuid::new_v4()),
                        sender_user_id: "brain".to_string(),
                        content: brain_response.content,
                        message_type: MessageType::BrainResponse,
                        timestamp: chrono::Utc::now().to_rfc3339(),
                        mentions: vec![],
                        reactions: Vec::new(),
                    });
                }
            }

            Ok(message)
        } else {
            Err(crate::error::SidecarError::validation(
                "Session not found".to_string(),
            ))
        }
    }

    /// Add reaction to message
    pub async fn add_reaction(
        &self,
        session_id: String,
        message_id: String,
        user_id: String,
        emoji: String,
    ) -> Result<()> {
        let mut sessions = self.active_sessions.write().await;

        if let Some(session) = sessions.get_mut(&session_id) {
            if let Some(message) = session
                .messages
                .iter_mut()
                .find(|m| m.message_id == message_id)
            {
                // Check if user already reacted with this emoji
                if message
                    .reactions
                    .iter()
                    .any(|r| r.user_id == user_id && r.emoji == emoji)
                {
                    return Ok(()); // Already reacted
                }

                message.reactions.push(MessageReaction {
                    user_id: user_id.clone(),
                    emoji: emoji.clone(),
                    timestamp: chrono::Utc::now().to_rfc3339(),
                });

                session.last_activity = chrono::Utc::now().to_rfc3339();
            }

            Ok(())
        } else {
            Err(crate::error::SidecarError::validation(
                "Session not found".to_string(),
            ))
        }
    }

    /// Create shared task
    pub async fn create_task(
        &self,
        session_id: String,
        user_id: String,
        title: String,
        description: String,
        assigned_to: Vec<String>,
        due_date: Option<String>,
    ) -> Result<String> {
        let mut sessions = self.active_sessions.write().await;

        if let Some(session) = sessions.get_mut(&session_id) {
            let task = SharedTask {
                task_id: format!("task-{}", uuid::Uuid::new_v4()),
                title,
                description,
                assigned_to,
                status: TaskStatus::Pending,
                created_by: user_id.clone(),
                created_at: chrono::Utc::now().to_rfc3339(),
                due_date,
            };

            let task_id = task.task_id.clone();
            let assigned_to = task.assigned_to.clone();
            let task_title = task.title.clone();

            session.shared_tasks.push(task);
            session.last_activity = chrono::Utc::now().to_rfc3339();

            // Add notification
            session.messages.push(CollaborationMessage {
                message_id: format!("msg-{}", uuid::Uuid::new_v4()),
                sender_user_id: "system".to_string(),
                content: format!("New task created: {}", task_title),
                message_type: MessageType::SystemNotification,
                timestamp: chrono::Utc::now().to_rfc3339(),
                mentions: assigned_to,
                reactions: Vec::new(),
            });

            Ok(task_id)
        } else {
            Err(crate::error::SidecarError::validation(
                "Session not found".to_string(),
            ))
        }
    }

    /// Update task status
    pub async fn update_task_status(
        &self,
        session_id: String,
        task_id: String,
        user_id: String,
        status: TaskStatus,
    ) -> Result<()> {
        let mut sessions = self.active_sessions.write().await;

        if let Some(session) = sessions.get_mut(&session_id) {
            if let Some(task) = session
                .shared_tasks
                .iter_mut()
                .find(|t| t.task_id == task_id)
            {
                task.status = status.clone();
                session.last_activity = chrono::Utc::now().to_rfc3339();

                // Add notification
                session.messages.push(CollaborationMessage {
                    message_id: format!("msg-{}", uuid::Uuid::new_v4()),
                    sender_user_id: "system".to_string(),
                    content: format!("Task '{}' status updated to {:?}", task.title, status),
                    message_type: MessageType::SystemNotification,
                    timestamp: chrono::Utc::now().to_rfc3339(),
                    mentions: task.assigned_to.clone(),
                    reactions: Vec::new(),
                });
            }

            Ok(())
        } else {
            Err(crate::error::SidecarError::validation(
                "Session not found".to_string(),
            ))
        }
    }

    /// Get session details
    pub async fn get_session(&self, session_id: String) -> Option<CollaborationSession> {
        let sessions = self.active_sessions.read().await;
        sessions.get(&session_id).cloned()
    }

    /// Get user's active sessions
    pub async fn get_user_sessions(&self, user_id: String) -> Vec<CollaborationSession> {
        let user_sessions = self.user_sessions.read().await;
        let sessions = self.active_sessions.read().await;

        if let Some(session_ids) = user_sessions.get(&user_id) {
            session_ids
                .iter()
                .filter_map(|id| sessions.get(id).cloned())
                .collect()
        } else {
            Vec::new()
        }
    }

    /// Leave session
    pub async fn leave_session(&self, session_id: String, user_id: String) -> Result<()> {
        let mut sessions = self.active_sessions.write().await;

        if let Some(session) = sessions.get_mut(&session_id) {
            // Remove participant
            session.participants.retain(|p| p.user_id != user_id);
            session.last_activity = chrono::Utc::now().to_rfc3339();

            // Add notification
            session.messages.push(CollaborationMessage {
                message_id: format!("msg-{}", uuid::Uuid::new_v4()),
                sender_user_id: "system".to_string(),
                content: format!("User {} left the session", user_id),
                message_type: MessageType::SystemNotification,
                timestamp: chrono::Utc::now().to_rfc3339(),
                mentions: vec![],
                reactions: Vec::new(),
            });

            // Remove from user_sessions
            let mut user_sessions = self.user_sessions.write().await;
            if let Some(session_ids) = user_sessions.get_mut(&user_id) {
                session_ids.retain(|id| id != &session_id);
            }

            Ok(())
        } else {
            Err(crate::error::SidecarError::validation(
                "Session not found".to_string(),
            ))
        }
    }

    /// Extract mentions from message
    fn extract_mentions(&self, content: &str) -> Vec<String> {
        // Simple @username extraction
        content
            .split('@')
            .skip(1)
            .filter_map(|s| {
                s.split_whitespace()
                    .next()
                    .map(|word| word.trim_matches(':').trim_matches(',').to_string())
            })
            .collect()
    }

    /// Get collaboration statistics
    pub async fn get_statistics(&self) -> CollaborationStatistics {
        let sessions = self.active_sessions.read().await;
        let user_sessions = self.user_sessions.read().await;

        let total_sessions = sessions.len();
        let total_participants = sessions
            .values()
            .map(|s| s.participants.len())
            .sum::<usize>();

        let total_messages = sessions.values().map(|s| s.messages.len()).sum::<usize>();

        let total_tasks = sessions
            .values()
            .map(|s| s.shared_tasks.len())
            .sum::<usize>();

        let active_sessions = sessions
            .values()
            .filter(|s| {
                let last_activity = chrono::DateTime::parse_from_rfc3339(&s.last_activity)
                    .unwrap_or_else(|_| chrono::Utc::now().into());
                let now = chrono::Utc::now();
                (now - last_activity.with_timezone(&chrono::Utc)).num_minutes() < 30
            })
            .count();

        CollaborationStatistics {
            total_sessions,
            total_participants,
            total_messages,
            total_tasks,
            active_sessions,
            average_participants_per_session: if total_sessions > 0 {
                total_participants as f64 / total_sessions as f64
            } else {
                0.0
            },
        }
    }
}

/// Collaboration statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CollaborationStatistics {
    pub total_sessions: usize,
    pub total_participants: usize,
    pub total_messages: usize,
    pub total_tasks: usize,
    pub active_sessions: usize,
    pub average_participants_per_session: f64,
}
