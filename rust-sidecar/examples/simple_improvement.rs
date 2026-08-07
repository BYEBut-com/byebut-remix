use byebut_sidecar::swarm::agents::code_improvement_agent::{CodeImprovementAgent, ImprovementTask};
use byebut_sidecar::llm_integration::{LLMConfig, LLMProvider};
use byebut_sidecar::swarm::types::{AutonomyLevel, SwarmMessage, SwarmMessagePayload, CorrelationId, AgentRole};
use byebut_sidecar::swarm::types::MessagePriority;
use byebut_sidecar::swarm::SwarmAgent;
use tokio::time::sleep;
use std::env;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Initialize logger
    tracing_subscriber::fmt()
        .with_max_level(tracing::Level::INFO)
        .init();
    
    println!("🚀 Demostración de mejoras reales con Groq");
    println!("==========================================\n");

    // Load .env.local from parent directory
    dotenv::from_filename("../.env.local").ok();
    
    let groq_api_key = env::var("GROQ_API_KEY")
        .unwrap_or_else(|_| "your_groq_api_key_here".to_string());
    
    let llm_config = LLMConfig {
        provider: LLMProvider::Groq,
        api_key: groq_api_key,
        model: "llama-3.1-8b-instant".to_string(),
        ..Default::default()
    };

    let project_root = env::current_dir()?.to_string_lossy().to_string();

    println!("📁 Project root: {}", project_root);
    
    let agent = CodeImprovementAgent::new(llm_config, project_root);
    
    agent.autonomy_level_changed(AutonomyLevel::Full).await;
    println!("🎯 Autonomy level: Full\n");

    // Mostrar código original
    println!("📄 Código original (examples/simple_code.rs):");
    let original_code = std::fs::read_to_string("examples/simple_code.rs")?;
    println!("{}", original_code);

    println!("\n🔧 Solicitando mejoras...\n");

    let task = ImprovementTask::BugFix {
        description: "Fix all bugs and improve code quality".to_string()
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
            file_path: "examples/simple_code.rs".to_string(),
        },
    };

    println!("📨 Enviando mensaje al agente...");
    let decision = agent.handle_message(&message).await;
    
    match decision {
        Some(d) => {
            println!("✅ Resultado: {}", d.action_proposed);
            if let Some(explanation) = d.explanation {
                println!("📝 {}", explanation.summary);
            }
        }
        None => {
            println!("❌ No se recibió respuesta del agente");
        }
    }

    sleep(std::time::Duration::from_secs(2)).await;

    println!("\n📄 Código mejorado:");
    let improved_code = std::fs::read_to_string("examples/simple_code.rs")?;
    println!("{}", improved_code);

    println!("\n{}", "=".repeat(50));
    println!("🔧 Segunda demostración: Mejorar otro archivo");
    println!("{}\n", "=".repeat(50));

    // Crear un nuevo archivo con bugs para mejorar
    let another_file = "examples/another_example.rs";
    let code_with_bugs = r#"
fn process_data(data: Vec<String>) -> Vec<String> {
    let result = Vec::new();
    for item in data {
        if item.len() > 5 {
            result.push(item);
        }
    }
    result
}

fn calculate_total(items: Vec<i32>) -> i32 {
    let total = 0;
    for item in items {
        total = total + item;
    }
    return total;
}
"#;
    std::fs::write(another_file, code_with_bugs)?;

    println!("📄 Código original (examples/another_example.rs):");
    println!("{}", code_with_bugs);

    println!("\n🔧 Solicitando mejoras...\n");

    let task2 = ImprovementTask::PerformanceOptimization {
        description: "Optimize code for better performance and idiomatic Rust".to_string()
    };
    
    let task_json2 = serde_json::to_string(&task2)?;
    let message2 = SwarmMessage {
        correlation_id: CorrelationId::new(),
        tenant_id: "demo_tenant".to_string(),
        sender: AgentRole::Orchestrator,
        recipient: Some(AgentRole::Habit),
        priority: MessagePriority::Normal,
        timestamp_ms: chrono::Utc::now().timestamp_millis() as u64,
        payload: SwarmMessagePayload::CodeImprovementRequest {
            task: task_json2,
            file_path: another_file.to_string(),
        },
    };

    println!("📨 Enviando mensaje al agente...");
    let decision2 = agent.handle_message(&message2).await;
    
    match decision2 {
        Some(d) => {
            println!("✅ Resultado: {}", d.action_proposed);
            if let Some(explanation) = d.explanation {
                println!("📝 {}", explanation.summary);
            }
        }
        None => {
            println!("❌ No se recibió respuesta del agente");
        }
    }

    sleep(std::time::Duration::from_secs(2)).await;

    println!("\n📄 Código mejorado:");
    let improved_code2 = std::fs::read_to_string(another_file)?;
    println!("{}", improved_code2);

    println!("\n🎉 Mejoras aplicadas exitosamente!");

    Ok(())
}
