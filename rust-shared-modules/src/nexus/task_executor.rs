// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! NEXUS Task Executor
//!
//! This module provides a task executor that sidecars can use to receive
//! and process tasks from the NEXUS gateway.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::Mutex;

/// Task assigned by NEXUS gateway
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssignedTask {
    pub task_id: String,
    pub required_capability: String,
    pub payload: serde_json::Value,
    pub assigned_at_epoch_ms: u64,
    pub timeout_ms: u64,
}

/// Task execution result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskResult {
    pub task_id: String,
    pub agent_id: String,
    pub status: TaskStatus,
    pub output: Option<serde_json::Value>,
    pub error: Option<String>,
    pub completed_at_epoch_ms: u64,
    pub execution_duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TaskStatus {
    Success,
    Failed,
    Timeout,
}

/// Task handler function signature
pub type TaskHandler = fn(task: &AssignedTask) -> Result<serde_json::Value, String>;

/// Task executor for processing NEXUS tasks
pub struct TaskExecutor {
    agent_id: String,
    gateway_url: String,
    handlers: Arc<Mutex<HashMap<String, TaskHandler>>>,
    #[allow(dead_code)]
    active_tasks: Arc<Mutex<HashMap<String, AssignedTask>>>,
}

impl TaskExecutor {
    pub fn new(agent_id: String, gateway_url: String) -> Self {
        Self {
            agent_id,
            gateway_url,
            handlers: Arc::new(Mutex::new(HashMap::new())),
            active_tasks: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    /// Register a handler for a specific capability
    pub async fn register_handler(&self, capability: String, handler: TaskHandler) {
        let mut handlers = self.handlers.lock().await;
        handlers.insert(capability, handler);
    }

    /// Execute a task synchronously
    pub async fn execute_task(&self, task: AssignedTask) -> TaskResult {
        let start_time = std::time::Instant::now();
        let handlers = self.handlers.lock().await;

        let handler = handlers.get(&task.required_capability);
        let (status, output, error) = match handler {
            Some(handler_fn) => match handler_fn(&task) {
                Ok(result) => (TaskStatus::Success, Some(result), None),
                Err(err) => (TaskStatus::Failed, None, Some(err)),
            },
            None => (
                TaskStatus::Failed,
                None,
                Some(format!(
                    "No handler for capability: {}",
                    task.required_capability
                )),
            ),
        };

        let duration_ms = start_time.elapsed().as_millis() as u64;

        TaskResult {
            task_id: task.task_id.clone(),
            agent_id: self.agent_id.clone(),
            status,
            output,
            error,
            completed_at_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
            execution_duration_ms: duration_ms,
        }
    }

    /// Report task result back to gateway
    pub async fn report_result(&self, result: TaskResult) -> Result<(), String> {
        let client = reqwest::Client::new();
        let url = format!("{}/api/gateway/nexus/tasks/result", self.gateway_url);

        let response = client
            .post(&url)
            .json(&result)
            .timeout(std::time::Duration::from_secs(5))
            .send()
            .await
            .map_err(|e| format!("Failed to send result: {}", e))?;

        if response.status().is_success() {
            Ok(())
        } else {
            Err(format!("Gateway returned error: {}", response.status()))
        }
    }

    /// Poll for new tasks from gateway
    pub async fn poll_tasks(&self) -> Result<Vec<AssignedTask>, String> {
        let client = reqwest::Client::new();
        let url = format!(
            "{}/api/gateway/nexus/tasks/poll?agent_id={}",
            self.gateway_url, self.agent_id
        );

        let response = client
            .get(&url)
            .timeout(std::time::Duration::from_secs(5))
            .send()
            .await
            .map_err(|e| format!("Failed to poll tasks: {}", e))?;

        if response.status().is_success() {
            let tasks: Vec<AssignedTask> = response
                .json()
                .await
                .map_err(|e| format!("Failed to parse tasks: {}", e))?;
            Ok(tasks)
        } else {
            Err(format!("Gateway returned error: {}", response.status()))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_task_executor_creation() {
        let executor = TaskExecutor::new(
            "test_agent".to_string(),
            "http://localhost:4040".to_string(),
        );
        assert_eq!(executor.agent_id, "test_agent");
    }

    #[tokio::test]
    async fn test_handler_registration() {
        let executor = TaskExecutor::new(
            "test_agent".to_string(),
            "http://localhost:4040".to_string(),
        );

        let handler: TaskHandler = |_task| Ok(serde_json::json!({"result": "ok"}));

        executor
            .register_handler("test_capability".to_string(), handler)
            .await;

        let handlers = executor.handlers.lock().await;
        assert!(handlers.contains_key("test_capability"));
    }

    #[test]
    fn test_task_execution_with_handler() {
        let executor = TaskExecutor::new(
            "test_agent".to_string(),
            "http://localhost:4040".to_string(),
        );

        let handler: TaskHandler = |_task| Ok(serde_json::json!({"result": "success"}));

        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            executor
                .register_handler("test_capability".to_string(), handler)
                .await;

            let task = AssignedTask {
                task_id: "task_001".to_string(),
                required_capability: "test_capability".to_string(),
                payload: serde_json::json!({}),
                assigned_at_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
                timeout_ms: 5000,
            };

            let result = executor.execute_task(task).await;
            assert!(matches!(result.status, TaskStatus::Success));
            assert!(result.output.is_some());
        });
    }

    #[test]
    fn test_task_execution_without_handler() {
        let executor = TaskExecutor::new(
            "test_agent".to_string(),
            "http://localhost:4040".to_string(),
        );

        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            let task = AssignedTask {
                task_id: "task_002".to_string(),
                required_capability: "nonexistent_capability".to_string(),
                payload: serde_json::json!({}),
                assigned_at_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
                timeout_ms: 5000,
            };

            let result = executor.execute_task(task).await;
            assert!(matches!(result.status, TaskStatus::Failed));
            assert!(result.error.is_some());
        });
    }
}
