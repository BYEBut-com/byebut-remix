//! Autonomous Code Improvement Agent Demo
//!
//! This example demonstrates the full autonomous code improvement cycle:
//! - Setting up the agent with LLM integration
//! - Processing improvement requests at different autonomy levels
//! - Showing the complete workflow: analysis → proposal → execution → validation
//!
//! Usage:
//!   cargo run --example autonomous_code_improvement

use byebut_sidecar::llm_integration::llm_client::{LLMConfig, LLMProvider};
use byebut_sidecar::swarm::agent::SwarmAgent;
use byebut_sidecar::swarm::agents::code_improvement_agent::{
    CodeImprovementAgent, ImprovementTask,
};
use byebut_sidecar::swarm::types::{
    AgentRole, AutonomyLevel, CorrelationId, SwarmMessage, SwarmMessagePayload,
};
use tokio::time::{sleep, Duration};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Load environment variables from .env.local in parent directory
    dotenv::from_filename("../.env.local").ok();

    // Initialize logging
    tracing_subscriber::fmt()
        .with_max_level(tracing::Level::INFO)
        .init();
    println!("🚀 Autonomous Code Improvement Agent Demo");
    println!("===========================================\n");

    // Initialize the LLM client
    println!("📡 Initializing LLM client...");
    let llm_config = LLMConfig {
        provider: LLMProvider::Groq,
        api_key: std::env::var("GROQ_API_KEY").unwrap_or_else(|_| "demo_key".to_string()),
        model: "llama-3.1-8b-instant".to_string(),
        ..Default::default()
    };

    // Initialize the code improvement agent
    let project_root = std::env::current_dir()?
        .parent()
        .and_then(|p| p.parent())
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|| ".".to_string());

    println!("📁 Project root: {}", project_root);

    let agent = CodeImprovementAgent::new(llm_config, project_root);

    // Set autonomy level to Full for real changes
    agent.autonomy_level_changed(AutonomyLevel::Full).await;
    println!("🎯 Autonomy level set to: Full (will apply real changes)\n");

    // Demonstrate different improvement tasks
    println!("📋 Demonstrating improvement tasks:\n");

    // Example 1: Bug fix task
    println!("1️⃣  Bug Fix Task");
    println!("   Task: Fix bugs in test_code.rs");

    let bug_fix_task = ImprovementTask::BugFix {
        description: "Fix bugs in calculate_average function".to_string(),
    };

    let task_json = serde_json::to_string(&bug_fix_task)?;
    let message = SwarmMessage {
        correlation_id: CorrelationId::new(),
        tenant_id: "demo_tenant".to_string(),
        sender: AgentRole::Orchestrator,
        recipient: Some(AgentRole::Habit),
        priority: byebut_sidecar::swarm::types::MessagePriority::Normal,
        timestamp_ms: chrono::Utc::now().timestamp_millis() as u64,
        payload: SwarmMessagePayload::CodeImprovementRequest {
            task: task_json,
            file_path: "examples/test_code.rs".to_string(),
        },
    };

    if let Some(decision) = agent.handle_message(&message).await {
        println!("   ✅ Decision received: {}", decision.action_proposed);
        if let Some(explanation) = decision.explanation {
            println!("   📝 Explanation: {}", explanation.summary);
            println!(
                "   🧠 Reasoning: {}",
                explanation.reasoning_steps.join(" | ")
            );
        }
        println!("   🎯 Confidence: {:.2}", decision.confidence);
    }

    // Wait longer to avoid rate limit
    sleep(Duration::from_secs(5)).await;

    // Demonstrate autonomy level changes
    println!("\n🔄 Demonstrating Autonomy Level Changes:\n");

    println!("🔹 Switching to Assisted mode (requires approval)");
    agent.autonomy_level_changed(AutonomyLevel::Assisted).await;

    let custom_task = ImprovementTask::Custom {
        prompt: "Add error handling for network requests".to_string(),
    };

    let task_json = serde_json::to_string(&custom_task)?;
    let message = SwarmMessage {
        correlation_id: CorrelationId::new(),
        tenant_id: "demo_tenant".to_string(),
        sender: AgentRole::Orchestrator,
        recipient: Some(AgentRole::Habit),
        priority: byebut_sidecar::swarm::types::MessagePriority::Normal,
        timestamp_ms: chrono::Utc::now().timestamp_millis() as u64,
        payload: SwarmMessagePayload::CodeImprovementRequest {
            task: task_json,
            file_path: "src/llm_integration/llm_client.rs".to_string(),
        },
    };

    if let Some(decision) = agent.handle_message(&message).await {
        println!("   ✅ Decision received: {}", decision.action_proposed);
        println!(
            "   🎯 Requires approval: {}",
            decision.requires_user_approval
        );
        println!("   🎯 Autonomy level: {:?}", decision.autonomy_level);
    }

    // Show agent status
    println!("\n📊 Agent Status:");
    let status = agent.status().await;
    println!("   Role: {:?}", status.role);
    println!("   Active: {}", status.is_active);
    println!("   Tasks processed: {}", status.processed_count);
    println!("   Decisions made: {}", status.decision_count);
    println!("   Avg latency: {:.2}ms", status.avg_latency_ms);
    println!("   Avg confidence: {:.2}", status.confidence_avg);

    // Demonstrate reflection/learning
    println!("\n🧠 Running reflection cycle...");
    if let Err(e) = agent.reflect().await {
        println!("   ⚠️  Reflection error: {}", e);
    } else {
        println!("   ✅ Reflection completed successfully");
    }

    println!("\n🎉 Demo completed successfully!");
    println!("\n📝 Summary:");
    println!("   - Agent can process various improvement tasks");
    println!("   - Different autonomy levels control execution behavior");
    println!("   - LLM integration provides intelligent code analysis");
    println!("   - Full cycle: analysis → proposal → validation → execution");
    println!("   - Learning system improves over time");

    Ok(())
}
