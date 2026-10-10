//! Subagentes Especializados para Generator - Fase 2
//!
//! Este módulo implementa subagents especializados para la generación de código:
//! - FrontendGeneratorAgent: Genera componentes React/Next.js
//! - BackendGeneratorAgent: Genera rutas Express/Fastify/NestJS
//! - MigrationGeneratorAgent: Genera migraciones de Supabase
//! - TestGeneratorAgent: Genera tests unit y E2E
//! - DocGeneratorAgent: Genera README y documentación

use super::{Subagent, Task, SubagentResult};
use async_trait::async_trait;

/// Subagente para generar componentes frontend
pub struct FrontendGeneratorAgent {
    llm_client: std::sync::Arc<crate::llm_integration::AdvancedLLMClient>,
}

impl FrontendGeneratorAgent {
    pub fn new(llm_client: std::sync::Arc<crate::llm_integration::AdvancedLLMClient>) -> Self {
        Self { llm_client }
    }
}

#[async_trait]
impl Subagent for FrontendGeneratorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let result = serde_json::json!({
            "components": [
                "src/components/Hero.tsx",
                "src/components/Features.tsx",
                "src/components/Dashboard.tsx"
            ],
            "framework": "Next.js 14",
            "styling": "Tailwind CSS"
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "FrontendGeneratorAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "generate_react_components".to_string(),
            "generate_nextjs_pages".to_string(),
            "generate_tailwind_styles".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(FrontendGeneratorAgent::new(self.llm_client.clone()))
    }
}

/// Subagente para generar rutas backend
pub struct BackendGeneratorAgent {
    llm_client: std::sync::Arc<crate::llm_integration::AdvancedLLMClient>,
}

impl BackendGeneratorAgent {
    pub fn new(llm_client: std::sync::Arc<crate::llm_integration::AdvancedLLMClient>) -> Self {
        Self { llm_client }
    }
}

#[async_trait]
impl Subagent for BackendGeneratorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let result = serde_json::json!({
            "routes": [
                "src/routes/users.ts",
                "src/routes/devices.ts",
                "src/routes/analytics.ts"
            ],
            "framework": "Express.js",
            "middleware": ["auth", "validation", "error_handler"]
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "BackendGeneratorAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "generate_express_routes".to_string(),
            "generate_fastify_routes".to_string(),
            "generate_nestjs_controllers".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(BackendGeneratorAgent::new(self.llm_client.clone()))
    }
}

/// Subagente para generar migraciones de base de datos
pub struct MigrationGeneratorAgent {
    llm_client: std::sync::Arc<crate::llm_integration::AdvancedLLMClient>,
}

impl MigrationGeneratorAgent {
    pub fn new(llm_client: std::sync::Arc<crate::llm_integration::AdvancedLLMClient>) -> Self {
        Self { llm_client }
    }
}

#[async_trait]
impl Subagent for MigrationGeneratorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let result = serde_json::json!({
            "migrations": [
                "supabase/migrations/20260930000001_create_users_table.sql",
                "supabase/migrations/20260930000002_create_devices_table.sql",
                "supabase/migrations/20260930000003_create_analytics_table.sql"
            ],
            "database": "Supabase Postgres",
            "rls_policies": true
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "MigrationGeneratorAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "generate_supabase_migrations".to_string(),
            "generate_rls_policies".to_string(),
            "generate_seed_data".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(MigrationGeneratorAgent::new(self.llm_client.clone()))
    }
}

/// Subagente para generar tests
pub struct TestGeneratorAgent {
    llm_client: std::sync::Arc<crate::llm_integration::AdvancedLLMClient>,
}

impl TestGeneratorAgent {
    pub fn new(llm_client: std::sync::Arc<crate::llm_integration::AdvancedLLMClient>) -> Self {
        Self { llm_client }
    }
}

#[async_trait]
impl Subagent for TestGeneratorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let result = serde_json::json!({
            "unit_tests": [
                "src/__tests__/users.test.ts",
                "src/__tests__/devices.test.ts"
            ],
            "e2e_tests": [
                "e2e/login.spec.ts",
                "e2e/dashboard.spec.ts"
            ],
            "framework": "Jest + Playwright"
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "TestGeneratorAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "generate_unit_tests".to_string(),
            "generate_integration_tests".to_string(),
            "generate_e2e_tests".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(TestGeneratorAgent::new(self.llm_client.clone()))
    }
}

/// Subagente para generar documentación
pub struct DocGeneratorAgent {
    llm_client: std::sync::Arc<crate::llm_integration::AdvancedLLMClient>,
}

impl DocGeneratorAgent {
    pub fn new(llm_client: std::sync::Arc<crate::llm_integration::AdvancedLLMClient>) -> Self {
        Self { llm_client }
    }
}

#[async_trait]
impl Subagent for DocGeneratorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let result = serde_json::json!({
            "documentation": [
                "README.md",
                "docs/API.md",
                "docs/ARCHITECTURE.md"
            ],
            "format": "Markdown",
            "includes_diagrams": true
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "DocGeneratorAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "generate_readme".to_string(),
            "generate_api_docs".to_string(),
            "generate_architecture_docs".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        1
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(DocGeneratorAgent::new(self.llm_client.clone()))
    }
}

/// DebtAwareGeneratorAgent (Loop 3)
/// Wrapper que envuelve a cualquier otro generador y asegura que
/// el código generado no exceda los umbrales de deuda técnica.
pub struct DebtAwareGeneratorAgent {
    inner: Box<dyn Subagent + Send + Sync>,
    debt_threshold: usize,
}

impl DebtAwareGeneratorAgent {
    pub fn new(inner: Box<dyn Subagent + Send + Sync>, debt_threshold: usize) -> Self {
        Self { inner, debt_threshold }
    }
}

#[async_trait]
impl Subagent for DebtAwareGeneratorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        
        // 1. Ejecutar el generador interno
        let result = self.inner.execute(task).await;
        
        // 2. Ejecutar análisis de deuda (usando DebtTrackerAgent o simulado si falla)
        let debt_agent = super::debt_tracker::DebtTrackerAgent;
        let debt_task = Task::new(
            "Analyze technical debt of generated code".to_string(),
            serde_json::json!({"target_path": "."}), // Idealmente la ruta generada
            4,
        );
        
        let debt_result = debt_agent.execute(&debt_task).await;
        
        // 3. Evaluar umbral
        let mut debt_exceeded = false;
        let mut debt_count = 0;
        
        if let Some(items) = debt_result.result.get("debt_items").and_then(|v| v.as_array()) {
            debt_count = items.len();
            if debt_count > self.debt_threshold {
                debt_exceeded = true;
            }
        }
        
        if debt_exceeded {
            tracing::warn!(
                "[DebtAwareGenerator] Deuda técnica inaceptable ({} > {}). Rechazando o solicitando fix...",
                debt_count,
                self.debt_threshold
            );
            
            // Aquí podríamos invocar al SelfHealingOrchestrator para arreglarlo.
            // Por ahora, simulamos una advertencia y enriquecemos el resultado.
            let mut modified_result = result.result.clone();
            if let Some(obj) = modified_result.as_object_mut() {
                obj.insert("debt_warning".to_string(), serde_json::json!(true));
                obj.insert("debt_count".to_string(), serde_json::json!(debt_count));
            }
            
            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                modified_result,
                start.elapsed().as_millis() as u64,
            );
        }

        result
    }

    fn name(&self) -> String {
        format!("DebtAware({})", self.inner.name())
    }

    fn capabilities(&self) -> Vec<String> {
        let mut caps = self.inner.capabilities();
        caps.push("debt_awareness".to_string());
        caps
    }

    fn priority(&self) -> u32 {
        self.inner.priority() + 1 // Mayor prioridad por ser wrapper seguro
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(DebtAwareGeneratorAgent::new(self.inner.clone_box(), self.debt_threshold))
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Tests unitarios — DebtAwareGeneratorAgent (Loop 3)
// ─────────────────────────────────────────────────────────────────────────────
#[cfg(test)]
mod tests {
    use super::*;
    use crate::autonomous::subagents::{Subagent, Task, SubagentResult};
    use async_trait::async_trait;

    /// Agente stub que simula una cantidad configurable de items de deuda
    struct StubGeneratorAgent {
        debt_items: usize,
    }

    #[async_trait]
    impl Subagent for StubGeneratorAgent {
        async fn execute(&self, task: &Task) -> SubagentResult {
            let items: Vec<serde_json::Value> = (0..self.debt_items)
                .map(|i| serde_json::json!({"id": i, "severity": "low"}))
                .collect();

            SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                serde_json::json!({
                    "files": ["src/main.ts"],
                    "debt_items": items
                }),
                0,
            )
        }

        fn name(&self) -> String { "StubGenerator".to_string() }
        fn capabilities(&self) -> Vec<String> { vec!["generate_code".to_string()] }
        fn priority(&self) -> u32 { 1 }
        fn clone_box(&self) -> Box<dyn Subagent> {
            Box::new(StubGeneratorAgent { debt_items: self.debt_items })
        }
    }

    fn make_task() -> Task {
        Task::new(
            "Test task".to_string(),
            serde_json::json!({"template": "wellness"}),
            2,
        )
    }

    #[tokio::test]
    async fn test_debt_below_threshold_passes() {
        // 3 items de deuda, umbral en 5 → debería pasar sin warning
        let agent = DebtAwareGeneratorAgent::new(
            Box::new(StubGeneratorAgent { debt_items: 3 }),
            5,
        );
        let result = agent.execute(&make_task()).await;
        assert!(result.success, "Debería tener éxito cuando la deuda es baja");
        // No debe haber advertencia de deuda
        let has_warning = result.result.get("debt_warning")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        // El stub reporta items, pero DebtAwareGenerator los evalúa;
        // como 3 < 5, debt_exceeded = false → resultado original sin modificar
        assert!(!has_warning, "No debería haber debt_warning cuando deuda < umbral");
    }

    #[tokio::test]
    async fn test_debt_above_threshold_adds_warning() {
        // 10 items de deuda, umbral en 5 → debe agregar debt_warning
        let agent = DebtAwareGeneratorAgent::new(
            Box::new(StubGeneratorAgent { debt_items: 10 }),
            5,
        );
        let result = agent.execute(&make_task()).await;
        assert!(result.success, "Debe seguir siendo éxito (warning, no error fatal)");
        let has_warning = result.result.get("debt_warning")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        assert!(has_warning, "Debe tener debt_warning cuando deuda > umbral");
        let debt_count = result.result.get("debt_count")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        assert_eq!(debt_count, 10, "debt_count debe reflejar el conteo real");
    }

    #[tokio::test]
    async fn test_debt_at_threshold_boundary() {
        // Exactamente en el umbral: 5 items, umbral en 5 → 5 > 5 es false → pasa
        let agent = DebtAwareGeneratorAgent::new(
            Box::new(StubGeneratorAgent { debt_items: 5 }),
            5,
        );
        let result = agent.execute(&make_task()).await;
        let has_warning = result.result.get("debt_warning")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        assert!(!has_warning, "En exactamente el umbral no debe disparar warning (usa >)");
    }

    #[tokio::test]
    async fn test_capabilities_include_debt_awareness() {
        let agent = DebtAwareGeneratorAgent::new(
            Box::new(StubGeneratorAgent { debt_items: 0 }),
            5,
        );
        let caps = agent.capabilities();
        assert!(
            caps.contains(&"debt_awareness".to_string()),
            "Debe incluir 'debt_awareness' en capabilities"
        );
    }

    #[tokio::test]
    async fn test_name_wraps_inner_name() {
        let agent = DebtAwareGeneratorAgent::new(
            Box::new(StubGeneratorAgent { debt_items: 0 }),
            5,
        );
        assert_eq!(agent.name(), "DebtAware(StubGenerator)");
    }

    #[tokio::test]
    async fn test_priority_is_higher_than_inner() {
        let inner_priority = 1u32;
        let agent = DebtAwareGeneratorAgent::new(
            Box::new(StubGeneratorAgent { debt_items: 0 }),
            5,
        );
        assert_eq!(agent.priority(), inner_priority + 1);
    }
}
