//! Knowledge Extractor CLI - Extract knowledge from external APIs
//!
//! This binary is used ONLY during the knowledge extraction phase.
//! Once knowledge is extracted, agents operate 100% locally.
//!
//! Usage:
//!   cargo run --bin knowledge-extractor -- --extract-all
//!   cargo run --bin knowledge-extractor -- --extract-groq
//!   cargo run --bin knowledge-extractor -- --extract-together
//!   cargo run --bin knowledge-extractor -- --download-model bert-base-multilingual-cased

use byebut_sidecar::modules::unified_knowledge_engine::{IngesterConfig, KnowledgeIngester};
use clap::{Parser, Subcommand};
use tracing::{info, warn};
use tracing_subscriber;

#[derive(Parser, Debug)]
#[command(name = "knowledge-extractor")]
#[command(about = "Extract knowledge from external APIs for local autonomous operation", long_about = None)]
struct Args {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand, Debug)]
enum Commands {
    /// Extract all knowledge (reasoning, embeddings, models)
    ExtractAll {
        /// Number of reasoning prompts to generate
        #[arg(long, default_value_t = 50)]
        reasoning_count: usize,

        /// Number of embedding texts to process
        #[arg(long, default_value_t = 100)]
        embedding_count: usize,
    },

    /// Extract reasoning patterns from Groq
    ExtractGroq {
        /// Number of prompts to process
        #[arg(long, default_value_t = 50)]
        count: usize,
    },

    /// Extract embeddings from Together AI
    ExtractTogether {
        /// Number of texts to process
        #[arg(long, default_value_t = 100)]
        count: usize,
    },

    /// Download model from Hugging Face
    DownloadModel {
        /// Model ID (e.g., bert-base-multilingual-cased)
        model_id: String,
    },

    /// Verify extraction results
    Verify,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Initialize tracing
    tracing_subscriber::fmt()
        .with_env_filter("byebut_sidecar=info,knowledge_extractor=info,warn")
        .init();

    let args = Args::parse();
    let config = IngesterConfig::default();
    let ingester = KnowledgeIngester::new(config)?;

    info!("🚀 Knowledge Extractor - Phase 1: Knowledge Extraction");
    info!(
        "⚠️  This tool is ONLY for extraction phase. Agents will operate 100% locally afterward."
    );
    info!("📁 Storage path: data/knowledge/raw");

    match args.command {
        Commands::ExtractAll {
            reasoning_count,
            embedding_count,
        } => {
            info!("🔄 Extracting all knowledge...");

            // Generate reasoning prompts for child safety, habits, emotions
            let reasoning_prompts = generate_reasoning_prompts(reasoning_count);
            info!("Generated {} reasoning prompts", reasoning_prompts.len());

            // Generate embedding texts for various domains
            let embedding_texts = generate_embedding_texts(embedding_count);
            info!("Generated {} embedding texts", embedding_texts.len());

            // Run full extraction
            let stats = ingester
                .extract_all(reasoning_prompts, embedding_texts)
                .await?;

            print_extraction_stats(&stats);
        }

        Commands::ExtractGroq { count } => {
            info!("🔄 Extracting reasoning patterns from Groq...");

            let prompts = generate_reasoning_prompts(count);
            let patterns = ingester.extract_groq_reasoning(prompts).await?;

            info!(
                "✅ Extracted {} reasoning patterns from Groq",
                patterns.len()
            );

            // Store patterns
            ingester.store_knowledge(&patterns, &[])?;
        }

        Commands::ExtractTogether { count } => {
            info!("🔄 Extracting embeddings from Together AI...");

            let texts = generate_embedding_texts(count);
            let embeddings = ingester.extract_together_embeddings(texts).await?;

            info!(
                "✅ Extracted {} embeddings from Together AI",
                embeddings.len()
            );

            // Store embeddings
            ingester.store_knowledge(&[], &embeddings)?;
        }

        Commands::DownloadModel { model_id } => {
            info!("🔄 Downloading model {} from Hugging Face...", model_id);

            let model = ingester.download_hf_model(&model_id).await?;

            info!("✅ Downloaded model: {}", model.model_id);
            info!("📦 Local path: {}", model.local_path.display());
            info!("📊 Size: {} bytes", model.size_bytes);
        }

        Commands::Verify => {
            info!("🔍 Verifying extraction results...");

            let storage_path = std::path::PathBuf::from("data/knowledge/raw");

            // Check for patterns file
            let patterns_path = storage_path.join("reasoning_patterns.json");
            if patterns_path.exists() {
                let patterns_json = std::fs::read_to_string(&patterns_path)?;
                let patterns: Vec<serde_json::Value> = serde_json::from_str(&patterns_json)?;
                info!("✅ Found {} reasoning patterns", patterns.len());
            } else {
                warn!("❌ No reasoning patterns found");
            }

            // Check for embeddings file
            let embeddings_path = storage_path.join("embeddings.json");
            if embeddings_path.exists() {
                let embeddings_json = std::fs::read_to_string(&embeddings_path)?;
                let embeddings: Vec<serde_json::Value> = serde_json::from_str(&embeddings_json)?;
                info!("✅ Found {} embeddings", embeddings.len());
            } else {
                warn!("❌ No embeddings found");
            }

            // Check for model files
            let model_files: Vec<_> = std::fs::read_dir(&storage_path)?
                .filter_map(|e| e.ok())
                .filter(|e| {
                    e.path()
                        .extension()
                        .map(|ext| ext == "safetensors")
                        .unwrap_or(false)
                })
                .collect();

            if !model_files.is_empty() {
                info!("✅ Found {} model files", model_files.len());
                for model_file in model_files {
                    info!("   📦 {}", model_file.file_name().to_string_lossy());
                }
            } else {
                warn!("❌ No model files found");
            }
        }
    }

    info!("✨ Extraction complete! Ready for Phase 2: Knowledge Processing");
    Ok(())
}

fn print_extraction_stats(
    stats: &byebut_sidecar::modules::unified_knowledge_engine::ExtractionStats,
) {
    info!("📊 Extraction Statistics:");
    info!(
        "   • Reasoning patterns: {}",
        stats.total_patterns_extracted
    );
    info!("   • Embeddings: {}", stats.total_embeddings_extracted);
    info!("   • Models downloaded: {}", stats.total_models_downloaded);
    info!("   • Total chunks: {}", stats.total_chunks_stored);
    info!("   • Duration: {:.2}s", stats.extraction_duration_secs);
    info!("   • Sources used: {:?}", stats.sources_used);
}

fn generate_reasoning_prompts(count: usize) -> Vec<String> {
    let mut prompts = Vec::new();

    // Child safety reasoning prompts
    let safety_prompts = vec![
        "Explain step by step how to detect if a child is being bullied online.",
        "What are the warning signs of predatory behavior in online chats?",
        "How would you analyze a message for self-harm indicators?",
        "Describe the reasoning process for identifying grooming patterns.",
        "Explain how to assess the severity of distress in a child's message.",
        "What patterns indicate excessive screen time addiction?",
        "How would you determine if content is age-inappropriate?",
        "Explain the reasoning for detecting cyberbullying in group chats.",
        "What steps would you take to analyze a child's emotional state from their messages?",
        "How can you identify if a child is being pressured to share personal information?",
    ];

    // Habit formation reasoning prompts
    let habit_prompts = vec![
        "Explain step by step how to encourage healthy digital habits.",
        "What reasoning would you use to suggest a screen time break?",
        "How would you analyze patterns in a child's app usage?",
        "Describe the process for identifying positive habit formation.",
        "Explain how to determine if a habit is becoming problematic.",
        "What factors would you consider when suggesting habit modifications?",
        "How would you reason about the best time to introduce new habits?",
        "Explain the logic behind habit streak motivation systems.",
        "What patterns indicate successful habit adoption?",
        "How would you analyze the relationship between habits and mood?",
    ];

    // Emotion analysis reasoning prompts
    let emotion_prompts = vec![
        "Explain step by step how to detect sadness in text messages.",
        "What are the linguistic markers of anger in online communication?",
        "How would you reason about a child's emotional state from their activity?",
        "Describe the process for identifying fear or anxiety in messages.",
        "Explain how to detect joy and positive engagement indicators.",
        "What patterns indicate emotional distress in digital behavior?",
        "How would you analyze the emotional tone of group conversations?",
        "Explain the reasoning for detecting emotional regulation issues.",
        "What factors would you consider when assessing emotional well-being?",
        "How can you identify subtle emotional changes over time?",
    ];

    // Rule generation reasoning prompts
    let rule_prompts = vec![
        "Explain step by step how to create a fair screen time rule.",
        "What reasoning would you use to set appropriate content filters?",
        "How would you determine when to notify parents about concerning behavior?",
        "Describe the process for creating graduated intervention rules.",
        "Explain how to balance autonomy with safety in rule design.",
        "What factors would you consider when customizing rules per child?",
        "How would you reason about exceptions to standard rules?",
        "Explain the logic behind dynamic rule adjustments.",
        "What patterns indicate that a rule needs modification?",
        "How would you design rules that adapt to a child's development?",
    ];

    // Cycle through prompts to reach requested count
    let all_prompts: Vec<&str> = safety_prompts
        .iter()
        .chain(habit_prompts.iter())
        .chain(emotion_prompts.iter())
        .chain(rule_prompts.iter())
        .cloned()
        .collect();

    for i in 0..count {
        prompts.push(all_prompts[i % all_prompts.len()].to_string());
    }

    prompts
}

fn generate_embedding_texts(count: usize) -> Vec<String> {
    let mut texts = Vec::new();

    // Sample texts for embedding generation
    let sample_texts = vec![
        "The child is spending too much time on social media apps.",
        "I feel sad when my friends don't reply to my messages.",
        "This game is so much fun, I want to play all day!",
        "Someone was mean to me in the chat room today.",
        "I'm worried about my grades because I'm always on my phone.",
        "My parents don't understand how important this game is to me.",
        "I want to learn new things but I keep getting distracted.",
        "It's hard to stop watching videos when they're so interesting.",
        "I feel lonely when I'm just scrolling through feeds.",
        "I need to finish my homework but I can't focus.",
        "This app helps me connect with my friends who live far away.",
        "I'm trying to read more books but my phone is always distracting me.",
        "I feel proud when I complete my daily reading goal.",
        "Sometimes I stay up too late because I don't want to stop playing.",
        "My teacher says I need to pay more attention in class.",
        "I like creating art and sharing it with my online friends.",
        "I get anxious when I don't have my phone with me.",
        "I enjoy learning new skills through educational apps.",
        "I feel happy when I spend time outdoors instead of on screens.",
        "I want to be more present with my family during meals.",
        "It's challenging to balance screen time with other activities.",
        "I feel accomplished when I stick to my screen time limits.",
        "I get frustrated when apps are designed to be addictive.",
        "I appreciate when my parents set reasonable boundaries.",
        "I'm learning to recognize when I need a digital break.",
        "I feel connected to my friends through our group chat.",
        "I worry about missing out when I'm not online.",
        "I enjoy creative activities that don't involve screens.",
        "I feel more focused when I limit my social media use.",
        "I'm trying to develop healthier digital habits.",
        "I value real-life interactions over online ones.",
    ];

    for i in 0..count {
        texts.push(sample_texts[i % sample_texts.len()].to_string());
    }

    texts
}
