use byebut_sidecar::swarm::agents::code_improvement_agent::{CodeImprovementAgent, ImprovementTask};
use byebut_sidecar::llm_integration::{LLMConfig, LLMProvider};
use byebut_sidecar::swarm::types::{AutonomyLevel, SwarmMessage, SwarmMessagePayload, CorrelationId, AgentRole};
use byebut_sidecar::swarm::types::MessagePriority;
use byebut_sidecar::swarm::SwarmAgent;
use tokio::time::{sleep, Duration};
use std::env;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("🚀 Mejorando llm_client.rs con Groq");
    println!("=====================================\n");

    // Load environment variables
    dotenv::dotenv().ok();
    
    // Initialize LLM client with Groq
    let groq_api_key = env::var("GROQ_API_KEY")
        .unwrap_or_else(|_| "your_groq_api_key_here".to_string());
    
    let llm_config = LLMConfig {
        provider: LLMProvider::Groq,
        api_key: groq_api_key,
        model: "llama-3.1-8b-instant".to_string(),
        ..Default::default()
    };

    let project_root = env::current_dir()?
        .parent()
        .and_then(|p| p.parent())
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|| ".".to_string());

    println!("📁 Project root: {}", project_root);
    
    let agent = CodeImprovementAgent::new(llm_config, project_root);
    
    // Set autonomy level to Full for real changes
    agent.autonomy_level_changed(AutonomyLevel::Full).await;
    println!("🎯 Autonomy level set to: Full (will apply real changes)\n");

    // Task: Add better error handling for network timeouts
    println!("📋 Task: Add timeout error handling to llm_client.rs\n");
    
    let task = ImprovementTask::Custom {
        prompt: "Add proper error handling for network timeouts in the HTTP requests. Add timeout configuration and retry logic for failed requests.".to_string()
    };
    
    let task_json = serde_json::to_string(&task)?;
    let message = SwarmMessage {
        correlation_id: CorrelationId::new(),
        tenant_id: "demo_tenant".to_string(),
        sender: AgentRole::Orchestrator,
        recipient: Some(AgentRole::Habit),
        priority: MessagePriority::Normal,
        timestamp_ms: chrono::Utc::now().timestamp_millis() as u64,
        payload: SwarmMessagePayload::CodeImprovementRequest {
            task: task_json,
            file_path: "src/llm_integration/llm_client.rs".to_string(),
        },
    };

    if let Some(decision) = agent.handle_message(&message).await {
        println!("   ✅ Decision received: {}", decision.action_proposed);
        if let Some(explanation) = decision.explanation {
            println!("   📝 Explanation: {}", explanation.summary);
        }
        println!("   🎯 Confidence: {:.2}", decision.confidence);
    }

    println!("\n⏳ Waiting for improvement to be applied...");
    sleep(Duration::from_secs(3)).await;

    println!("\n📊 Agent Status:");
    let status = agent.status().await;
    println!("   Tasks processed: {}", status.processed_count);
    println!("   Decisions made: {}", status.decision_count);
    println!("   Avg latency: {:.2}ms", status.avg_latency_ms);

    println!("\n🎉 Improvement completed!");
    println!("📝 Check src/llm_integration/llm_client.rs for the changes");

    Ok(())
}
