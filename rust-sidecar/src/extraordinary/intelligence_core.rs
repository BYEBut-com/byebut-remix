//! Intelligence Core - Orchestrate all extraordinary capabilities
//!
//! This system implements:
//! - Central intelligence coordination
use super::{
    ArchitectureGenerator, CollaborationSystem, ContextualLearning, CreativityEngine,
    MentoringSystem, PersonalizationEngine, PredictionEngine, TechnologyResearcher,
    UIPredictionEngine, VisualizationEngine, WorkflowOptimizer,
};
use crate::llm_integration::rag_system::{RAGConfig, RAGSystem};
use anyhow::Result;
/// - Multi-engine orchestration
/// - Context-aware decision making
/// - Opportunity detection and alerting
/// - Future-oriented insights
/// - **REAL OPENAI INTEGRATION** (Production-ready via reqwest)
/// - **RAG SYSTEM** (Knowledge base + semantic search)
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;

/// Intelligence core with REAL OpenAI integration via reqwest + RAG System
pub struct IntelligenceCore {
    openai_api_key: Option<String>,
    rag_system: Arc<RAGSystem>,
    prediction_engine: Arc<Mutex<PredictionEngine>>,
    contextual_learning: Arc<Mutex<ContextualLearning>>,
    #[allow(dead_code)]
    architecture_generator: Arc<Mutex<ArchitectureGenerator>>,
    mentoring_system: Arc<Mutex<MentoringSystem>>,
    creativity_engine: Arc<Mutex<CreativityEngine>>,
    collaboration_system: Arc<Mutex<CollaborationSystem>>,
    #[allow(dead_code)]
    visualization_engine: Arc<Mutex<VisualizationEngine>>,
    workflow_optimizer: Arc<Mutex<WorkflowOptimizer>>,
    technology_researcher: Arc<Mutex<TechnologyResearcher>>,
    personalization_engine: Arc<Mutex<PersonalizationEngine>>,
    ui_prediction_engine: Arc<UIPredictionEngine>,
    user_id: String,
    use_real_ai: bool, // Toggle para usar OpenAI real o heurísticas
}

/// Comprehensive insight
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComprehensiveInsight {
    pub insight_id: String,
    pub insight_type: InsightType,
    pub title: String,
    pub description: String,
    pub actionable_items: Vec<ActionableItem>,
    pub confidence: f64,
    pub urgency: Urgency,
    pub source_engine: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum InsightType {
    Opportunity,
    Warning,
    Suggestion,
    Innovation,
    Learning,
    Optimization,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionableItem {
    pub item_id: String,
    pub description: String,
    pub effort: String,
    pub expected_benefit: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Urgency {
    Immediate,
    Soon,
    Eventually,
    Informational,
}

/// Opportunity alert
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpportunityAlert {
    pub alert_id: String,
    pub opportunity_type: OpportunityType,
    pub description: String,
    pub why_now: String,
    pub potential_impact: String,
    pub first_mover_advantage: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum OpportunityType {
    Technology,
    Market,
    Innovation,
    Efficiency,
    Learning,
}

impl IntelligenceCore {
    pub fn new(user_id: String) -> Self {
        // Intentar obtener API key de OpenAI, si no existe usar modo heurístico
        let openai_api_key = std::env::var("OPENAI_API_KEY").ok();
        let use_real_ai = openai_api_key.is_some();

        // Inicializar RAG System
        let rag_config = RAGConfig::default();
        let rag_system = Arc::new(RAGSystem::new(rag_config));

        // Inicializar UI Prediction Engine
        let ui_config = super::ui_prediction_engine::UIPredictionConfig::default();
        let ui_prediction_engine = Arc::new(UIPredictionEngine::new(ui_config));

        Self {
            openai_api_key,
            rag_system,
            prediction_engine: Arc::new(Mutex::new(PredictionEngine::new())),
            contextual_learning: Arc::new(Mutex::new(ContextualLearning::new())),
            architecture_generator: Arc::new(Mutex::new(ArchitectureGenerator::new())),
            mentoring_system: Arc::new(Mutex::new(MentoringSystem::new())),
            creativity_engine: Arc::new(Mutex::new(CreativityEngine::new())),
            collaboration_system: Arc::new(Mutex::new(CollaborationSystem::new())),
            visualization_engine: Arc::new(Mutex::new(VisualizationEngine::new())),
            workflow_optimizer: Arc::new(Mutex::new(WorkflowOptimizer::new())),
            technology_researcher: Arc::new(Mutex::new(TechnologyResearcher::new())),
            personalization_engine: Arc::new(Mutex::new(PersonalizationEngine::new())),
            ui_prediction_engine,
            user_id,
            use_real_ai,
        }
    }

    /// Initialize RAG System with knowledge base
    pub async fn initialize_rag(&self, knowledge_base_path: &str) -> Result<()> {
        self.rag_system
            .load_knowledge_base(knowledge_base_path)
            .await?;
        self.rag_system.index_documents().await?;
        tracing::info!("RAG System initialized with knowledge base");
        Ok(())
    }

    /// Generate comprehensive insights for the user using REAL OpenAI when available
    pub async fn generate_insights(&self, context: &str) -> Result<Vec<ComprehensiveInsight>> {
        // Si tenemos API key de OpenAI, usar IA real
        if self.use_real_ai {
            return self.generate_insights_with_openai(context).await;
        }

        // Fallback a heurísticas si no hay API key
        self.generate_insights_heuristic(context).await
    }

    /// Generate insights using REAL OpenAI GPT-4 via reqwest + RAG context
    async fn generate_insights_with_openai(
        &self,
        context: &str,
    ) -> Result<Vec<ComprehensiveInsight>> {
        let api_key = self
            .openai_api_key
            .as_ref()
            .ok_or_else(|| anyhow::anyhow!("OpenAI API key not configured"))?;

        // Obtener contexto relevante del RAG System
        let rag_context = self
            .rag_system
            .build_context_for_query(context, 2000)
            .await
            .unwrap_or_default();

        let prompt = format!(
            "Como experto en bienestar digital y hábitos saludables, genera 3 insights específicas para: {}
            
            CONTEXTO DE BASE DE CONOCIMIENTO:
            {}
            
            Responde SOLO en formato JSON válido con esta estructura exacta:
            [
              {{
                \"insight_type\": \"Opportunity\" | \"Warning\" | \"Suggestion\" | \"Innovation\",
                \"title\": \"título corto\",
                \"description\": \"descripción detallada basada en el contexto\",
                \"actionable_items\": [
                  {{
                    \"description\": \"acción específica\",
                    \"effort\": \"Low\" | \"Medium\" | \"High\",
                    \"expected_benefit\": \"porcentaje con %\"
                  }}
                ],
                \"confidence\": 0.0-1.0,
                \"urgency\": \"Immediate\" | \"Soon\" | \"Eventually\"
              }}
            ]
            
            NO incluyas texto adicional fuera del JSON.",
            context, rag_context
        );

        // Llamar a OpenAI API usando reqwest
        let client = reqwest::Client::new();
        let response = client
            .post("https://api.openai.com/v1/chat/completions")
            .header("Authorization", format!("Bearer {}", api_key))
            .header("Content-Type", "application/json")
            .json(&serde_json::json!({
                "model": "gpt-3.5-turbo",
                "messages": [
                    {
                        "role": "user",
                        "content": prompt
                    }
                ],
                "temperature": 0.7,
                "max_tokens": 1000
            }))
            .send()
            .await
            .map_err(|e| anyhow::anyhow!("OpenAI API request failed: {}", e))?;

        if !response.status().is_success() {
            let status = response.status();
            let error_text = response.text().await.unwrap_or_default();
            tracing::warn!("OpenAI API returned error {}: {}", status, error_text);
            return self.generate_insights_heuristic(context).await;
        }

        let response_json: serde_json::Value = response
            .json()
            .await
            .map_err(|e| anyhow::anyhow!("Failed to parse OpenAI response: {}", e))?;

        let response_text = response_json["choices"][0]["message"]["content"]
            .as_str()
            .ok_or_else(|| anyhow::anyhow!("Invalid OpenAI response format"))?;

        // Parsear respuesta JSON de OpenAI
        match serde_json::from_str::<Vec<OpenAIInsight>>(response_text) {
            Ok(openai_insights) => {
                let insights: Vec<ComprehensiveInsight> = openai_insights
                    .into_iter()
                    .map(|oi| ComprehensiveInsight {
                        insight_id: uuid::Uuid::new_v4().to_string(),
                        insight_type: match oi.insight_type.as_str() {
                            "Opportunity" => InsightType::Opportunity,
                            "Warning" => InsightType::Warning,
                            "Suggestion" => InsightType::Suggestion,
                            "Innovation" => InsightType::Innovation,
                            _ => InsightType::Suggestion,
                        },
                        title: oi.title,
                        description: oi.description,
                        actionable_items: oi
                            .actionable_items
                            .into_iter()
                            .map(|ai| ActionableItem {
                                item_id: uuid::Uuid::new_v4().to_string(),
                                description: ai.description,
                                effort: ai.effort,
                                expected_benefit: ai.expected_benefit,
                            })
                            .collect(),
                        confidence: oi.confidence,
                        urgency: match oi.urgency.as_str() {
                            "Immediate" => Urgency::Immediate,
                            "Soon" => Urgency::Soon,
                            "Eventually" => Urgency::Eventually,
                            _ => Urgency::Eventually,
                        },
                        source_engine: "OpenAI-GPT35-RAG".to_string(),
                    })
                    .collect();

                tracing::info!("Generated {} insights using OpenAI + RAG", insights.len());
                Ok(insights)
            }
            Err(e) => {
                tracing::warn!(
                    "Failed to parse OpenAI response: {}, falling back to heuristics",
                    e
                );
                self.generate_insights_heuristic(context).await
            }
        }
    }

    /// Generate insights using heurísticas (fallback cuando no hay OpenAI)
    async fn generate_insights_heuristic(
        &self,
        context: &str,
    ) -> Result<Vec<ComprehensiveInsight>> {
        let mut insights = Vec::new();

        // Use prediction engine to anticipate needs
        let prediction_context = super::prediction_engine::PredictionContext {
            current_activity: context.to_string(),
            recent_actions: vec![],
            time_of_day: chrono::Utc::now().format("%H:%M").to_string(),
            project_state: "active".to_string(),
            user_state: super::prediction_engine::UserState {
                focus_level: 0.8,
                energy_level: 0.7,
                stress_level: 0.3,
                expertise_level: 0.75,
            },
        };

        let mut prediction_engine = self.prediction_engine.lock().await;
        if let Ok(prediction) = prediction_engine.predict_next_action(&prediction_context) {
            insights.push(ComprehensiveInsight {
                insight_id: uuid::Uuid::new_v4().to_string(),
                insight_type: InsightType::Opportunity,
                title: "Anticipated Need".to_string(),
                description: prediction.predicted_action,
                actionable_items: prediction
                    .suggested_actions
                    .into_iter()
                    .map(|sa| ActionableItem {
                        item_id: sa.action_id,
                        description: sa.description,
                        effort: format!("{:?}", sa.effort),
                        expected_benefit: format!("{:.0}%", sa.expected_benefit * 100.0),
                    })
                    .collect(),
                confidence: prediction.confidence,
                urgency: match prediction.time_horizon {
                    super::prediction_engine::TimeHorizon::Immediate => Urgency::Immediate,
                    super::prediction_engine::TimeHorizon::ShortTerm => Urgency::Soon,
                    _ => Urgency::Eventually,
                },
                source_engine: "PredictionEngine-Heuristic".to_string(),
            });
        }

        // Use technology researcher to find opportunities
        let mut tech_researcher = self.technology_researcher.lock().await;
        if let Ok(research) = tech_researcher.research_topic("rust") {
            for opportunity in &research.opportunities {
                insights.push(ComprehensiveInsight {
                    insight_id: uuid::Uuid::new_v4().to_string(),
                    insight_type: InsightType::Innovation,
                    title: "Technology Opportunity".to_string(),
                    description: opportunity.description.clone(),
                    actionable_items: vec![ActionableItem {
                        item_id: uuid::Uuid::new_v4().to_string(),
                        description: "Evaluate this opportunity".to_string(),
                        effort: "Medium".to_string(),
                        expected_benefit: format!("{:.0}%", opportunity.potential_impact * 100.0),
                    }],
                    confidence: research.confidence,
                    urgency: if opportunity.first_mover_advantage {
                        Urgency::Soon
                    } else {
                        Urgency::Eventually
                    },
                    source_engine: "TechnologyResearcher-Heuristic".to_string(),
                });
            }
        }

        // Use creativity engine for innovative solutions
        insights.push(ComprehensiveInsight {
            insight_id: uuid::Uuid::new_v4().to_string(),
            insight_type: InsightType::Innovation,
            title: "Creative Workflow Improvement".to_string(),
            description: "Consider implementing time-blocking techniques to improve productivity and reduce context switching".to_string(),
            actionable_items: vec![
                ActionableItem {
                    item_id: "time-blocking-1".to_string(),
                    description: "Implement time-blocking in daily schedule".to_string(),
                    effort: "Medium".to_string(),
                    expected_benefit: "25%".to_string(),
                },
                ActionableItem {
                    item_id: "time-blocking-2".to_string(),
                    description: "Use focus periods for deep work".to_string(),
                    effort: "Low".to_string(),
                    expected_benefit: "15%".to_string(),
                },
            ],
            confidence: 0.75,
            urgency: Urgency::Eventually,
            source_engine: "CreativityEngine-Heuristic".to_string(),
        });

        // Personalize insights based on user profile
        let personalization_engine = self.personalization_engine.lock().await;
        let personalized_insights = insights
            .iter()
            .map(|insight| {
                let adapted_description =
                    personalization_engine.adapt_response(&self.user_id, &insight.description);
                ComprehensiveInsight {
                    description: adapted_description,
                    ..insight.clone()
                }
            })
            .collect();

        Ok(personalized_insights)
    }

    /// Detect and alert about opportunities
    pub async fn detect_opportunities(&self) -> Result<Vec<OpportunityAlert>> {
        let mut alerts = Vec::new();

        // Check for emerging technologies
        let tech_researcher = self.technology_researcher.lock().await;
        let emerging = tech_researcher.get_emerging_technologies();

        for tech in emerging {
            alerts.push(OpportunityAlert {
                alert_id: uuid::Uuid::new_v4().to_string(),
                opportunity_type: OpportunityType::Technology,
                description: format!("Emerging technology: {}", tech),
                why_now: "Early adoption window".to_string(),
                potential_impact: "High - first mover advantage".to_string(),
                first_mover_advantage: true,
            });
        }

        // Check for workflow optimization opportunities
        let workflow_optimizer = self.workflow_optimizer.lock().await;
        let activities = vec![super::workflow_optimizer::Activity {
            activity_id: "1".to_string(),
            activity_type: super::workflow_optimizer::ActivityType::DeepWork,
            duration_minutes: 60,
            timestamp: "09:00".to_string(),
        }];

        if let Ok(analysis) = workflow_optimizer.analyze_workflow(&activities) {
            for opportunity in analysis.optimization_opportunities {
                alerts.push(OpportunityAlert {
                    alert_id: uuid::Uuid::new_v4().to_string(),
                    opportunity_type: OpportunityType::Efficiency,
                    description: opportunity.description,
                    why_now: "Current workflow has bottlenecks".to_string(),
                    potential_impact: format!(
                        "{:.0}% improvement",
                        opportunity.expected_improvement * 100.0
                    ),
                    first_mover_advantage: false,
                });
            }
        }

        Ok(alerts)
    }

    /// Teach only what's needed (personalized learning)
    pub async fn teach_what_needed(
        &self,
        topic: &str,
        current_level: super::mentoring_system::SkillLevel,
    ) -> Result<String> {
        let mut mentoring_system = self.mentoring_system.lock().await;
        let session = mentoring_system.create_mentoring_session(topic, current_level)?;

        let personalization_engine = self.personalization_engine.lock().await;
        let personalized_content = personalization_engine.adapt_response(
            &self.user_id,
            &format!(
                "Learning session for {}: {} concepts, {} exercises",
                topic,
                session.content.concepts.len(),
                session.exercises.len()
            ),
        );

        Ok(personalized_content)
    }

    /// Collaborate as co-developer
    pub async fn collaborate(&self, code: &str, context: &str) -> Result<String> {
        let collab_context = super::collaboration_system::CollaborationContext {
            project: "current".to_string(),
            current_task: context.to_string(),
            code_context: code.to_string(),
            goals: vec![],
            constraints: vec![],
        };

        let mut collaboration_system = self.collaboration_system.lock().await;
        let session = collaboration_system.start_collaboration(
            super::collaboration_system::CollaborationType::PairProgramming,
            collab_context,
        )?;

        let suggestion = collaboration_system.provide_suggestion(&session.session_id, code)?;

        let personalization_engine = self.personalization_engine.lock().await;
        let personalized_suggestion =
            personalization_engine.adapt_response(&self.user_id, &suggestion.description);

        Ok(personalized_suggestion)
    }

    /// Be sharp and astute - provide keen insights
    pub async fn provide_keen_insight(&self, situation: &str) -> Result<String> {
        let mut creativity_engine = self.creativity_engine.lock().await;
        let solution = creativity_engine.generate_creative_solution(situation, &[])?;

        let personalization_engine = self.personalization_engine.lock().await;
        let personalized = personalization_engine.adapt_response(
            &self.user_id,
            &format!(
                "Keen insight: {} (Innovation level: {:?})",
                solution.solution, solution.innovation_level
            ),
        );

        Ok(personalized)
    }

    /// Learn from user interaction
    pub async fn learn_from_interaction(
        &self,
        user_message: &str,
        agent_response: &str,
        context: &str,
    ) {
        let mut contextual_learning = self.contextual_learning.lock().await;
        let interaction = super::contextual_learning::InteractionContext {
            context_id: uuid::Uuid::new_v4().to_string(),
            situation: context.to_string(),
            user_response: user_message.to_string(),
            agent_response: agent_response.to_string(),
            effectiveness: 0.8,
        };
        let _ = contextual_learning.learn_from_interaction(&interaction);

        let mut personalization_engine = self.personalization_engine.lock().await;
        let interaction_data = super::personalization_engine::InteractionData {
            user_message: user_message.to_string(),
            agent_response: agent_response.to_string(),
            context: context.to_string(),
        };
        personalization_engine.learn_from_interaction(&self.user_id, &interaction_data);
    }

    /// Get overall intelligence status
    pub async fn get_intelligence_status(&self) -> IntelligenceStatus {
        let prediction_engine = self.prediction_engine.lock().await;
        let contextual_learning = self.contextual_learning.lock().await;
        let _personalization_engine = self.personalization_engine.lock().await;

        IntelligenceStatus {
            user_id: self.user_id.clone(),
            adaptation_level: 0.8, // Placeholder - would need to implement method in PersonalizationEngine
            prediction_accuracy: prediction_engine.get_accuracy_stats(),
            learning_insights: contextual_learning.get_learning_insights(),
            active_engines: vec![
                "PredictionEngine".to_string(),
                "ContextualLearning".to_string(),
                "ArchitectureGenerator".to_string(),
                "MentoringSystem".to_string(),
                "CreativityEngine".to_string(),
                "CollaborationSystem".to_string(),
                "VisualizationEngine".to_string(),
                "WorkflowOptimizer".to_string(),
                "TechnologyResearcher".to_string(),
                "PersonalizationEngine".to_string(),
                "UIPredictionEngine".to_string(),
            ],
        }
    }

    /// Generate UI/UX predictions for interface optimization
    pub async fn predict_ui_improvements(
        &self,
        context: &super::ui_prediction_engine::InterfaceContext,
    ) -> Result<super::ui_prediction_engine::UIPrediction> {
        self.ui_prediction_engine.analyze_interface(context)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IntelligenceStatus {
    pub user_id: String,
    pub adaptation_level: f64,
    pub prediction_accuracy: super::prediction_engine::PredictionAccuracy,
    pub learning_insights: super::contextual_learning::LearningInsights,
    pub active_engines: Vec<String>,
}

impl Default for IntelligenceCore {
    fn default() -> Self {
        Self::new("default_user".to_string())
    }
}

// Estructuras para parsear respuestas de OpenAI
#[derive(Debug, Clone, Serialize, Deserialize)]
struct OpenAIInsight {
    insight_type: String,
    title: String,
    description: String,
    actionable_items: Vec<OpenAIActionableItem>,
    confidence: f64,
    urgency: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct OpenAIActionableItem {
    description: String,
    effort: String,
    expected_benefit: String,
}
