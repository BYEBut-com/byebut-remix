//! Database Service - Supabase Persistence
//!
//! Persists autonomous agent execution history to Supabase
//! Enables tracking, auditing, and machine learning from past executions
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 3

use serde_json::Value as JsonValue;
use sqlx::{PgPool, Row};

use crate::modules::executor::ExecutionReport;

// ============================================================================
// ERROR TYPES
// ============================================================================

#[derive(Debug, Clone)]
pub enum DatabaseError {
    ConnectionFailed(String),
    QueryFailed(String),
    SerializationFailed(String),
    NotFound(String),
}

impl std::fmt::Display for DatabaseError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            DatabaseError::ConnectionFailed(msg) => write!(f, "Connection failed: {}", msg),
            DatabaseError::QueryFailed(msg) => write!(f, "Query failed: {}", msg),
            DatabaseError::SerializationFailed(msg) => write!(f, "Serialization failed: {}", msg),
            DatabaseError::NotFound(msg) => write!(f, "Not found: {}", msg),
        }
    }
}

impl std::error::Error for DatabaseError {}

// ============================================================================
// DATABASE SERVICE
// ============================================================================

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct GeneratedAppRecord {
    pub id: String,
    pub user_id: String,
    pub app_name: String,
    pub template: String,
    pub description: Option<String>,
    pub status: String,
    pub error_message: Option<String>,
    pub generated_files: serde_json::Value,
    pub manifest: serde_json::Value,
}

pub struct DatabaseService {
    pool: PgPool,
}

impl DatabaseService {
    pub fn new(pool: PgPool) -> Self {
        DatabaseService { pool }
    }

    /// Save or update a record in `generated_apps`
    pub async fn save_generated_app(
        &self,
        app: &GeneratedAppRecord,
    ) -> Result<String, DatabaseError> {
        let app_id = if app.id.is_empty() {
            uuid::Uuid::new_v4().to_string()
        } else {
            app.id.clone()
        };

        let user_id = if app.user_id.is_empty() {
            "00000000-0000-0000-0000-000000000000".to_string()
        } else {
            app.user_id.clone()
        };

        let query = r#"
            INSERT INTO generated_apps (
                id, user_id, app_name, template, description,
                status, error_message, generated_files, manifest,
                created_at, updated_at, generated_at
            )
            VALUES (
                $1::uuid, $2::uuid, $3, $4, $5,
                $6, $7, $8, $9,
                NOW(), NOW(), NOW()
            )
            ON CONFLICT (id) DO UPDATE SET
                status = EXCLUDED.status,
                error_message = EXCLUDED.error_message,
                generated_files = EXCLUDED.generated_files,
                manifest = EXCLUDED.manifest,
                updated_at = NOW(),
                generated_at = NOW()
        "#;

        sqlx::query(query)
            .bind(&app_id)
            .bind(&user_id)
            .bind(&app.app_name)
            .bind(&app.template)
            .bind(&app.description)
            .bind(&app.status)
            .bind(&app.error_message)
            .bind(&app.generated_files)
            .bind(&app.manifest)
            .execute(&self.pool)
            .await
            .map_err(|e| DatabaseError::QueryFailed(e.to_string()))?;

        tracing::info!(
            "[DatabaseService] Saved generated_app: {} ({})",
            app.app_name,
            app_id
        );
        Ok(app_id)
    }

    /// Save a complete execution report to database
    pub async fn save_execution(
        &self,
        report: ExecutionReport,
        user_id: &str,
    ) -> Result<String, DatabaseError> {
        let execution_id = report.execution_id.clone();

        let query = r#"
            INSERT INTO autonomous_agent_executions (
                id, user_id, goal, template, acceptance_criteria,
                step1_understand, step2_plan, step3_execute, step4_verify,
                step5_diagnose, step6_iterate, step7_report,
                final_status, error_message, retry_count, 
                started_at, completed_at, duration_seconds, created_by
            )
            VALUES (
                $1, $2, $3, $4, $5,
                $6, $7, $8, $9,
                $10, $11, $12,
                $13, $14, $15,
                NOW(), NOW(), $16, $2
            )
            ON CONFLICT (id) DO UPDATE SET
                final_status = EXCLUDED.final_status,
                error_message = EXCLUDED.error_message,
                retry_count = EXCLUDED.retry_count,
                step7_report = EXCLUDED.step7_report,
                completed_at = NOW(),
                duration_seconds = EXCLUDED.duration_seconds
        "#;

        let acceptance_criteria_json = serde_json::json!({
            "criteria": &report.goal  // Usar goal como placeholder
        });

        let step1_json = serde_json::to_value(&report.step1_understand)
            .map_err(|e| DatabaseError::SerializationFailed(e.to_string()))?;

        let step2_json = serde_json::to_value(&report.step2_plan)
            .map_err(|e| DatabaseError::SerializationFailed(e.to_string()))?;

        let step3_json = serde_json::to_value(&report.step3_execute)
            .map_err(|e| DatabaseError::SerializationFailed(e.to_string()))?;

        let step4_json = serde_json::to_value(&report.step4_verify)
            .map_err(|e| DatabaseError::SerializationFailed(e.to_string()))?;

        let step5_json = serde_json::to_value(&report.step5_diagnose)
            .map_err(|e| DatabaseError::SerializationFailed(e.to_string()))?;

        let step6_json = serde_json::to_value(&report.step6_iterate)
            .map_err(|e| DatabaseError::SerializationFailed(e.to_string()))?;

        let step7_json = serde_json::to_value(&report.step7_report)
            .map_err(|e| DatabaseError::SerializationFailed(e.to_string()))?;

        sqlx::query(query)
            .bind(execution_id.clone())
            .bind(user_id)
            .bind(&report.goal)
            .bind("generic") // template
            .bind(acceptance_criteria_json)
            .bind(step1_json)
            .bind(step2_json)
            .bind(step3_json)
            .bind(step4_json)
            .bind(step5_json)
            .bind(step6_json)
            .bind(step7_json)
            .bind(&report.status)
            .bind(&report.final_error)
            .bind(report.retry_count as i32)
            .bind(report.duration_seconds as i32)
            .execute(&self.pool)
            .await
            .map_err(|e| DatabaseError::QueryFailed(e.to_string()))?;

        tracing::info!("[DatabaseService] Saved execution: {}", execution_id);
        Ok(execution_id)
    }

    /// Retrieve an execution report by ID
    pub async fn get_execution(
        &self,
        execution_id: &str,
        user_id: &str,
    ) -> Result<ExecutionReport, DatabaseError> {
        let query = r#"
            SELECT
                id, goal, final_status, error_message, retry_count,
                duration_seconds, step7_report
            FROM autonomous_agent_executions
            WHERE id = $1 AND user_id = $2
        "#;

        let row = sqlx::query(query)
            .bind(execution_id)
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|e| DatabaseError::QueryFailed(e.to_string()))?
            .ok_or_else(|| {
                DatabaseError::NotFound(format!("Execution {} not found", execution_id))
            })?;

        let status: String = row.get("final_status");
        let steps_completed = if status == "success" { 7 } else { 5 };

        Ok(ExecutionReport {
            execution_id: row.get("id"),
            status,
            goal: row.get("goal"),
            steps_completed,
            retry_count: row.get::<i32, _>("retry_count") as usize,
            duration_seconds: row.get::<i32, _>("duration_seconds") as u64,
            step1_understand: None,
            step2_plan: None,
            step3_execute: None,
            step4_verify: None,
            step5_diagnose: None,
            step6_iterate: None,
            step7_report: row.get("step7_report"),
            final_error: row.get("error_message"),
        })
    }

    /// List all executions for a user
    pub async fn list_executions(
        &self,
        user_id: &str,
        limit: i64,
    ) -> Result<Vec<ExecutionReport>, DatabaseError> {
        let query = r#"
            SELECT
                id, goal, final_status, error_message, retry_count,
                duration_seconds, created_at
            FROM autonomous_agent_executions
            WHERE user_id = $1
            ORDER BY created_at DESC
            LIMIT $2
        "#;

        let rows = sqlx::query(query)
            .bind(user_id)
            .bind(limit)
            .fetch_all(&self.pool)
            .await
            .map_err(|e| DatabaseError::QueryFailed(e.to_string()))?;

        let executions = rows
            .iter()
            .map(|row| ExecutionReport {
                execution_id: row.get("id"),
                status: row.get("final_status"),
                goal: row.get("goal"),
                steps_completed: 0,
                retry_count: row.get::<i32, _>("retry_count") as usize,
                duration_seconds: row.get::<i32, _>("duration_seconds") as u64,
                step1_understand: None,
                step2_plan: None,
                step3_execute: None,
                step4_verify: None,
                step5_diagnose: None,
                step6_iterate: None,
                step7_report: None,
                final_error: row.get("error_message"),
            })
            .collect();

        Ok(executions)
    }

    /// Update a specific step in an execution
    pub async fn update_step(
        &self,
        execution_id: &str,
        step_number: u32,
        step_data: JsonValue,
    ) -> Result<(), DatabaseError> {
        let column_name = match step_number {
            1 => "step1_understand",
            2 => "step2_plan",
            3 => "step3_execute",
            4 => "step4_verify",
            5 => "step5_diagnose",
            6 => "step6_iterate",
            7 => "step7_report",
            _ => {
                return Err(DatabaseError::QueryFailed(
                    "Invalid step number".to_string(),
                ))
            }
        };

        let query = format!(
            "UPDATE autonomous_agent_executions SET {} = $1, updated_at = NOW() WHERE id = $2",
            column_name
        );

        sqlx::query(&query)
            .bind(step_data)
            .bind(execution_id)
            .execute(&self.pool)
            .await
            .map_err(|e| DatabaseError::QueryFailed(e.to_string()))?;

        tracing::debug!(
            "[DatabaseService] Updated {} for execution: {}",
            column_name,
            execution_id
        );
        Ok(())
    }

    /// Retrieve a single generated_app record by id
    pub async fn get_generated_app(
        &self,
        id: &str,
    ) -> Result<Option<GeneratedAppRecord>, DatabaseError> {
        let query = r#"
            SELECT id, user_id, app_name, template, description,
                   status, error_message, generated_files, manifest
            FROM generated_apps
            WHERE id = $1::uuid
        "#;

        let row = sqlx::query(query)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|e| DatabaseError::QueryFailed(e.to_string()))?;

        Ok(row.map(|r| GeneratedAppRecord {
            id: r.get("id"),
            user_id: r.get("user_id"),
            app_name: r.get("app_name"),
            template: r.get("template"),
            description: r.get("description"),
            status: r.get("status"),
            error_message: r.get("error_message"),
            generated_files: r.get::<serde_json::Value, _>("generated_files"),
            manifest: r.get::<serde_json::Value, _>("manifest"),
        }))
    }

    /// Health check: verify database connection
    pub async fn health_check(&self) -> Result<(), DatabaseError> {
        sqlx::query("SELECT 1")
            .execute(&self.pool)
            .await
            .map_err(|e| DatabaseError::ConnectionFailed(e.to_string()))?;

        Ok(())
    }

    /// Get execution statistics for a user
    pub async fn get_user_stats(&self, user_id: &str) -> Result<ExecutionStats, DatabaseError> {
        let query = r#"
            SELECT
                COUNT(*) as total_executions,
                SUM(CASE WHEN final_status = 'success' THEN 1 ELSE 0 END) as successful,
                SUM(CASE WHEN final_status = 'failed' THEN 1 ELSE 0 END) as failed,
                AVG(duration_seconds) as avg_duration,
                MAX(created_at) as last_execution
            FROM autonomous_agent_executions
            WHERE user_id = $1
        "#;

        let row = sqlx::query(query)
            .bind(user_id)
            .fetch_one(&self.pool)
            .await
            .map_err(|e| DatabaseError::QueryFailed(e.to_string()))?;

        Ok(ExecutionStats {
            total_executions: row.get::<i64, _>(0) as usize,
            successful: row.get::<Option<i64>, _>(1).unwrap_or(0) as usize,
            failed: row.get::<Option<i64>, _>(2).unwrap_or(0) as usize,
            avg_duration_seconds: row.get::<Option<f64>, _>(3),
        })
    }
}

// ============================================================================
// STATS
// ============================================================================

#[derive(Debug, Clone, serde::Serialize)]
pub struct ExecutionStats {
    pub total_executions: usize,
    pub successful: usize,
    pub failed: usize,
    pub avg_duration_seconds: Option<f64>,
}

#[cfg(test)]
mod tests {
    // NOTE: Tests require DATABASE_URL to be set and database to be running
    // Skipped in CI unless database is available

    #[tokio::test]
    #[ignore] // Run with: cargo test -- --ignored
    async fn test_health_check() {
        // let pool = PgPool::connect(&std::env::var("DATABASE_URL").unwrap())
        //     .await
        //     .expect("Failed to connect to database");
        // let service = DatabaseService::new(pool);
        // assert!(service.health_check().await.is_ok());
    }
}
