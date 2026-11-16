// PHASE 1: UX Master Orchestrator
// Autonomous orchestration of UX improvement tasks with DAG-based scheduling

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};
use chrono::{DateTime, Utc};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum TaskStatus {
    Pending,
    InProgress,
    Blocked,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UXTask {
    pub id: String,
    pub phase: String,
    pub description: String,
    pub dependencies: Vec<String>,
    pub assigned_agent: String,
    pub status: TaskStatus,
    pub priority: u8,
    pub estimated_hours: f32,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub blocker_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhaseProgress {
    pub phase: u8,
    pub total_tasks: usize,
    pub completed_tasks: usize,
    pub in_progress_tasks: usize,
    pub blocked_tasks: usize,
    pub failed_tasks: usize,
    pub completion_percentage: f32,
    pub estimated_hours_remaining: f32,
    pub blockers: Vec<BlockerInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockerInfo {
    pub task_id: String,
    pub task_description: String,
    pub reason: String,
    pub suggested_action: String,
}

pub struct UXMasterOrchestrator {
    tasks: Arc<Mutex<HashMap<String, UXTask>>>,
    execution_dag: Arc<Mutex<Vec<Vec<String>>>>,
}

impl UXMasterOrchestrator {
    pub fn new() -> Self {
        Self {
            tasks: Arc::new(Mutex::new(HashMap::new())),
            execution_dag: Arc::new(Mutex::new(Vec::new())),
        }
    }

    /// Initialize Phase 1 tasks
    pub fn initialize_phase1(&self) {
        let mut tasks = self.tasks.lock().unwrap_or_else(|e| e.into_inner());
        
        // Task 1: UX Orchestrator implementation
        tasks.insert("P1-T1".to_string(), UXTask {
            id: "P1-T1".to_string(),
            phase: "1".to_string(),
            description: "Implement UX Master Orchestrator".to_string(),
            dependencies: vec![],
            assigned_agent: "SentientArchitect".to_string(),
            status: TaskStatus::Completed,
            priority: 10,
            estimated_hours: 2.0,
            started_at: Some(Utc::now()),
            completed_at: Some(Utc::now()),
            blocker_reason: None,
        });

        // Task 2: Accessibility audit
        tasks.insert("P1-T2".to_string(), UXTask {
            id: "P1-T2".to_string(),
            phase: "1".to_string(),
            description: "Run WCAG AA accessibility audit with axe-core".to_string(),
            dependencies: vec![],
            assigned_agent: "OmniscientTester".to_string(),
            status: TaskStatus::Pending,
            priority: 10,
            estimated_hours: 1.0,
            started_at: None,
            completed_at: None,
            blocker_reason: None,
        });

        // Task 3: High contrast mode
        tasks.insert("P1-T3".to_string(), UXTask {
            id: "P1-T3".to_string(),
            phase: "1".to_string(),
            description: "Implement high contrast mode (CSS + Toggle component)".to_string(),
            dependencies: vec!["P1-T2".to_string()],
            assigned_agent: "CodeCloneArmy".to_string(),
            status: TaskStatus::Pending,
            priority: 9,
            estimated_hours: 3.0,
            started_at: None,
            completed_at: None,
            blocker_reason: None,
        });

        // Task 4: Design token sync
        tasks.insert("P1-T4".to_string(), UXTask {
            id: "P1-T4".to_string(),
            phase: "1".to_string(),
            description: "Automate design token sync from CSS to TypeScript".to_string(),
            dependencies: vec![],
            assigned_agent: "SentientArchitect".to_string(),
            status: TaskStatus::Pending,
            priority: 8,
            estimated_hours: 2.0,
            started_at: None,
            completed_at: None,
            blocker_reason: None,
        });

        // Task 5: Keyboard navigation
        tasks.insert("P1-T5".to_string(), UXTask {
            id: "P1-T5".to_string(),
            phase: "1".to_string(),
            description: "Fix keyboard navigation (tab order, focus traps, shortcuts)".to_string(),
            dependencies: vec!["P1-T2".to_string()],
            assigned_agent: "PredictiveDebugger".to_string(),
            status: TaskStatus::Pending,
            priority: 9,
            estimated_hours: 4.0,
            started_at: None,
            completed_at: None,
            blocker_reason: None,
        });

        // Task 6: ARIA labels
        tasks.insert("P1-T6".to_string(), UXTask {
            id: "P1-T6".to_string(),
            phase: "1".to_string(),
            description: "Add missing ARIA labels (AST-based auto-fix)".to_string(),
            dependencies: vec!["P1-T2".to_string()],
            assigned_agent: "CodeCloneArmy".to_string(),
            status: TaskStatus::Pending,
            priority: 9,
            estimated_hours: 3.0,
            started_at: None,
            completed_at: None,
            blocker_reason: None,
        });

        // Task 7: Contrast fixes
        tasks.insert("P1-T7".to_string(), UXTask {
            id: "P1-T7".to_string(),
            phase: "1".to_string(),
            description: "Auto-fix color contrast violations (≥4.5:1)".to_string(),
            dependencies: vec!["P1-T2".to_string()],
            assigned_agent: "PredictiveDebugger".to_string(),
            status: TaskStatus::Pending,
            priority: 10,
            estimated_hours: 2.0,
            started_at: None,
            completed_at: None,
            blocker_reason: None,
        });
    }

    /// Build DAG from task dependencies
    pub fn build_dag(&self) {
        let tasks = self.tasks.lock().unwrap_or_else(|e| e.into_inner());
        let mut dag = Vec::new();
        let mut scheduled = HashSet::new();
        
        // Layer 0: no dependencies
        let layer0: Vec<String> = tasks
            .iter()
            .filter(|(_, t)| t.dependencies.is_empty())
            .map(|(id, _)| id.clone())
            .collect();
        
        scheduled.extend(layer0.iter().cloned());
        dag.push(layer0);

        // Subsequent layers
        loop {
            let next_layer: Vec<String> = tasks
                .iter()
                .filter(|(id, t)| {
                    !scheduled.contains(*id) 
                        && t.dependencies.iter().all(|dep| scheduled.contains(dep))
                })
                .map(|(id, _)| id.clone())
                .collect();
            
            if next_layer.is_empty() {
                break;
            }
            
            scheduled.extend(next_layer.iter().cloned());
            dag.push(next_layer);
        }
        
        *self.execution_dag.lock().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production") = dag;
    }

    /// Schedule phase execution
    pub fn schedule_phase(&self, phase: u8) {
        match phase {
            1 => self.initialize_phase1(),
            _ => eprintln!("Phase {} not yet defined", phase),
        }
        
        self.build_dag();
    }

    /// Get current phase progress
    pub fn track_progress(&self) -> PhaseProgress {
        // Calcular stats en scope acotado: detect_blockers() re-toma el mismo
        // Mutex y std::sync::Mutex no es reentrante — sostener el guard aquí
        // producía deadlock (test_progress_tracking colgaba el test suite).
        let (total, completed, in_progress, blocked, failed, estimated_hours_remaining) = {
            let tasks = self.tasks.lock().unwrap_or_else(|e| e.into_inner());

            let total = tasks.len();
            let completed =
                tasks.iter().filter(|(_, t)| t.status == TaskStatus::Completed).count();
            let in_progress =
                tasks.iter().filter(|(_, t)| t.status == TaskStatus::InProgress).count();
            let blocked = tasks.iter().filter(|(_, t)| t.status == TaskStatus::Blocked).count();
            let failed = tasks.iter().filter(|(_, t)| t.status == TaskStatus::Failed).count();

            let estimated_hours_remaining: f32 = tasks
                .iter()
                .filter(|(_, t)| t.status != TaskStatus::Completed)
                .map(|(_, t)| t.estimated_hours)
                .sum();

            (total, completed, in_progress, blocked, failed, estimated_hours_remaining)
        };

        let completion_percentage = if total > 0 {
            (completed as f32 / total as f32) * 100.0
        } else {
            0.0
        };

        let blockers = self.detect_blockers();
        
        PhaseProgress {
            phase: 1,
            total_tasks: total,
            completed_tasks: completed,
            in_progress_tasks: in_progress,
            blocked_tasks: blocked,
            failed_tasks: failed,
            completion_percentage,
            estimated_hours_remaining,
            blockers,
        }
    }

    /// Detect blocked tasks and suggest actions
    pub fn detect_blockers(&self) -> Vec<BlockerInfo> {
        let tasks = self.tasks.lock().unwrap_or_else(|e| e.into_inner());
        
        tasks
            .iter()
            .filter(|(_, t)| t.status == TaskStatus::Blocked)
            .map(|(id, t)| {
                let reason = t.blocker_reason.clone()
                    .unwrap_or_else(|| "Unknown blocker".to_string());
                
                let suggested_action = if t.dependencies.iter().any(|dep| {
                    tasks.get(dep).map_or(false, |dt| dt.status == TaskStatus::Failed)
                }) {
                    "Resolve failed dependency tasks first".to_string()
                } else {
                    "Check task prerequisites and agent availability".to_string()
                };
                
                BlockerInfo {
                    task_id: id.clone(),
                    task_description: t.description.clone(),
                    reason,
                    suggested_action,
                }
            })
            .collect()
    }

    /// Update task status
    pub fn update_task_status(&self, task_id: &str, new_status: TaskStatus, blocker_reason: Option<String>) {
        let mut tasks = self.tasks.lock().unwrap_or_else(|e| e.into_inner());
        
        if let Some(task) = tasks.get_mut(task_id) {
            let old_status = task.status.clone();
            task.status = new_status.clone();
            
            match new_status {
                TaskStatus::InProgress if old_status == TaskStatus::Pending => {
                    task.started_at = Some(Utc::now());
                },
                TaskStatus::Completed => {
                    task.completed_at = Some(Utc::now());
                },
                TaskStatus::Blocked => {
                    task.blocker_reason = blocker_reason;
                },
                _ => {}
            }
        }
    }

    /// Get next runnable tasks (dependencies satisfied)
    pub fn get_runnable_tasks(&self) -> Vec<String> {
        let tasks = self.tasks.lock().unwrap_or_else(|e| e.into_inner());
        
        tasks
            .iter()
            .filter(|(_, t)| {
                t.status == TaskStatus::Pending
                    && t.dependencies.iter().all(|dep| {
                        tasks.get(dep).map_or(false, |dt| dt.status == TaskStatus::Completed)
                    })
            })
            .map(|(id, _)| id.clone())
            .collect()
    }

    /// Get all tasks
    pub fn get_all_tasks(&self) -> Vec<UXTask> {
        let tasks = self.tasks.lock().unwrap_or_else(|e| e.into_inner());
        tasks.values().cloned().collect()
    }

    /// Get execution DAG
    pub fn get_execution_dag(&self) -> Vec<Vec<String>> {
        self.execution_dag.lock().unwrap_or_else(|e| e.into_inner()).clone()
    }
}

impl Default for UXMasterOrchestrator {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_phase1_initialization() {
        let orchestrator = UXMasterOrchestrator::new();
        orchestrator.schedule_phase(1);
        
        let tasks = orchestrator.get_all_tasks();
        assert_eq!(tasks.len(), 7);
    }

    #[test]
    fn test_dag_building() {
        let orchestrator = UXMasterOrchestrator::new();
        orchestrator.schedule_phase(1);
        
        let dag = orchestrator.get_execution_dag();
        assert!(!dag.is_empty());
        
        // Layer 0 should have tasks with no dependencies
        let layer0 = &dag[0];
        assert!(layer0.contains(&"P1-T1".to_string()));
        assert!(layer0.contains(&"P1-T2".to_string()));
    }

    #[test]
    fn test_progress_tracking() {
        let orchestrator = UXMasterOrchestrator::new();
        orchestrator.schedule_phase(1);
        
        let progress = orchestrator.track_progress();
        assert_eq!(progress.total_tasks, 7);
        assert_eq!(progress.completed_tasks, 1); // P1-T1 is pre-completed
        assert!(progress.completion_percentage > 0.0);
    }

    #[test]
    fn test_runnable_tasks() {
        let orchestrator = UXMasterOrchestrator::new();
        orchestrator.schedule_phase(1);
        
        let runnable = orchestrator.get_runnable_tasks();
        assert!(runnable.contains(&"P1-T2".to_string()));
        assert!(runnable.contains(&"P1-T4".to_string()));
    }
}
