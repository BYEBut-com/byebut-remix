//! Ejemplo de uso del Sistema de Subagentes de ByeBut
//!
//! Este archivo demuestra cómo usar el sistema de subagents implementado
//! en las 5 fases:
//! - Fase 1: Foundation (Subagent trait, SubagentOrchestrator)
//! - Fase 2: Generator subagents (Frontend, Backend, Migrations, Tests, Docs)
//! - Fase 3: Predictions subagents (7 motores para PredictionsPanel)
//! - Fase 4: Testing subagents (Unit, Integration, E2E, Performance, Security, A11y)
//! - Fase 5: Investigation subagents (CodeSearch, WebSearch, StackOverflow, etc.)

use super::dataviz::*;
use super::generator::*;
use super::investigation::*;
use super::predictions::*;
use super::testing::*;
use super::*;

/// Ejemplo: Registrar y ejecutar subagents
pub async fn example_usage() {
    // Crear orquestador con máximo 4 tareas concurrentes
    let orchestrator = SubagentOrchestrator::new(4);

    // Crear cliente LLM (dummy para ejemplo)
    let llm_client = std::sync::Arc::new(crate::llm_integration::AdvancedLLMClient::new(
        crate::llm_integration::LLMConfig::default(),
    ));

    // Crear dependencias para DataVizAgent
    let ts_analyzer =
        std::sync::Arc::new(crate::modules::typescript_analyzer::TypeScriptAnalyzer::new(None));
    let template_engine = std::sync::Arc::new(
        crate::modules::visualization_templates::VisualizationTemplateEngine::new(None),
    );
    let frontend_generator = std::sync::Arc::new(FrontendGeneratorAgent::new_with_defaults(
        llm_client.clone(),
    ));

    // === FASE 4: Registrar DataViz Subagent ===
    orchestrator
        .register_subagent(Box::new(DataVizAgent::new(
            ts_analyzer,
            template_engine,
            frontend_generator,
            None, // Sin Knowledge Graph por ahora
        )))
        .await;

    // === Fase 2: Registrar Generator Subagents ===
    orchestrator
        .register_subagent(Box::new(FrontendGeneratorAgent::new_with_defaults(
            llm_client.clone(),
        )))
        .await;
    orchestrator
        .register_subagent(Box::new(BackendGeneratorAgent::new(llm_client.clone())))
        .await;
    orchestrator
        .register_subagent(Box::new(MigrationGeneratorAgent::new(llm_client.clone())))
        .await;
    orchestrator
        .register_subagent(Box::new(TestGeneratorAgent::new(llm_client.clone())))
        .await;
    orchestrator
        .register_subagent(Box::new(DocGeneratorAgent::new(llm_client.clone())))
        .await;

    // === Fase 3: Registrar Predictions Subagents ===
    orchestrator
        .register_subagent(Box::new(CodeAnalysisAgent))
        .await;
    orchestrator
        .register_subagent(Box::new(PredictionsAgent))
        .await;
    orchestrator
        .register_subagent(Box::new(InsightsAgent::new()))
        .await;
    orchestrator
        .register_subagent(Box::new(WorkflowAgent))
        .await;
    orchestrator
        .register_subagent(Box::new(CreativityAgent))
        .await;
    orchestrator
        .register_subagent(Box::new(TechnologyAgent::new()))
        .await;
    orchestrator.register_subagent(Box::new(MarketAgent)).await;

    // === Fase 4: Registrar Testing Subagents ===
    orchestrator
        .register_subagent(Box::new(UnitTestAgent))
        .await;
    orchestrator
        .register_subagent(Box::new(IntegrationTestAgent))
        .await;
    orchestrator.register_subagent(Box::new(E2ETestAgent)).await;
    orchestrator
        .register_subagent(Box::new(PerformanceTestAgent))
        .await;
    orchestrator
        .register_subagent(Box::new(SecurityTestAgent))
        .await;
    orchestrator
        .register_subagent(Box::new(AccessibilityTestAgent))
        .await;

    // === Fase 5: Registrar Investigation Subagents ===
    orchestrator
        .register_subagent(Box::new(CodeSearchAgent))
        .await;
    orchestrator
        .register_subagent(Box::new(WebSearchAgent::default()))
        .await;
    orchestrator
        .register_subagent(Box::new(StackOverflowAgent))
        .await;
    orchestrator
        .register_subagent(Box::new(DocumentationAgent))
        .await;
    orchestrator.register_subagent(Box::new(GitHubAgent)).await;
    orchestrator
        .register_subagent(Box::new(ErrorPatternAgent))
        .await;

    println!(
        "✅ {} subagents registrados",
        orchestrator.registered_subagents_count().await
    );

    // Enviar tareas de ejemplo
    let mut task1 = Task::new(
        "Generar componentes frontend",
        serde_json::json!({"app_type": "wellness"}),
        3,
    );
    task1.required_capability = Some("generate_react_components".to_string());
    orchestrator.submit_task(task1).await;

    let mut task2 = Task::new(
        "Analizar código estáticamente",
        serde_json::json!({"target": "src/services"}),
        4,
    );
    task2.required_capability = Some("static_analysis".to_string());
    orchestrator.submit_task(task2).await;

    let mut task3 = Task::new(
        "Ejecutar tests unitarios",
        serde_json::json!({"coverage": true}),
        4,
    );
    task3.required_capability = Some("jest_tests".to_string());
    orchestrator.submit_task(task3).await;

    println!("📊 {} tareas en cola", orchestrator.queue_depth().await);

    // Iniciar orquestador (en producción esto correría en background)
    // orchestrator.start().await;

    println!("🚀 Sistema de subagents listo para ejecutar");
}
