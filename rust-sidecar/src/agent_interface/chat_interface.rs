//! Chat Interface - Messaging interface for agent interaction
//! 
//! This system implements:
//! - Chat-like interface for agent communication
//! - Natural language command processing with reasoning engines
//! - Context-aware responses using self-questioning and decision engines
//! - Conversation history with memory
//! - Rich message formatting
//! - Autonomous decision-making capabilities

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use crate::agent_interface::AgentCommandProcessor;
use crate::error::Result;
use crate::autonomous::{AutonomousAgent, SelfQuestioningSystem, DecisionEngine, self_questioning::LogicChain, decision_engine::Decision};

/// Chat message
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub id: String,
    pub role: MessageRole,
    pub content: String,
    pub timestamp: String,
    pub metadata: Option<MessageMetadata>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum MessageRole {
    User,
    Agent,
    System,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageMetadata {
    pub command_type: Option<String>,
    pub confidence: Option<f64>,
    pub requires_approval: Option<bool>,
    pub auto_executed: Option<bool>,
    pub reasoning_trace: Option<Vec<String>>,
    pub decision_confidence: Option<f64>,
}

/// Reasoning step for chain-of-thought
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReasoningStep {
    pub step_id: String,
    pub thought: String,
    pub confidence: f64,
    pub timestamp: String,
    pub context: HashMap<String, String>,
}

/// User intent analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IntentAnalysis {
    pub intent: Intent,
    pub confidence: f64,
    pub entities: Vec<String>,
    pub context: HashMap<String, String>,
    pub agent_knowledge_score: f64,
}

/// User intent types
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum Intent {
    CodeAnalysis,
    CodeImprovement,
    BugFixing,
    CodeGeneration,
    DecisionMaking,
    Explanation,
    HelpRequest,
    StatusQuery,
    GeneralConversation,
}

/// Enhanced chat interface with autonomous reasoning
pub struct ChatInterface {
    command_processor: AgentCommandProcessor,
    conversation_history: Vec<ChatMessage>,
    context: HashMap<String, String>,
    autonomous_agent: Arc<RwLock<AutonomousAgent>>,
    self_questioning: SelfQuestioningSystem,
    decision_engine: DecisionEngine,
    reasoning_memory: Vec<ReasoningStep>,
}

impl ChatInterface {
    pub fn new() -> Self {
        let autonomous_agent = Arc::new(RwLock::new(AutonomousAgent::new("ByeBut-AI-Agent")));
        Self {
            command_processor: AgentCommandProcessor::new(),
            conversation_history: Vec::new(),
            context: HashMap::new(),
            autonomous_agent,
            self_questioning: SelfQuestioningSystem::new(),
            decision_engine: DecisionEngine::new(),
            reasoning_memory: Vec::new(),
        }
    }

    pub fn with_agent(autonomous_agent: AutonomousAgent) -> Self {
        Self {
            command_processor: AgentCommandProcessor::new(),
            conversation_history: Vec::new(),
            context: HashMap::new(),
            autonomous_agent: Arc::new(RwLock::new(autonomous_agent)),
            self_questioning: SelfQuestioningSystem::new(),
            decision_engine: DecisionEngine::new(),
            reasoning_memory: Vec::new(),
        }
    }

    /// Process chat message
    pub async fn process_message(&mut self, message: &str) -> Result<ChatMessage> {
        // Add user message to history
        let user_message = ChatMessage {
            id: uuid::Uuid::new_v4().to_string(),
            role: MessageRole::User,
            content: message.to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            metadata: None,
        };
        self.conversation_history.push(user_message.clone());

        // Process as command or natural language
        let response = if self.is_command(message) {
            self.process_command_message(message).await?
        } else {
            self.process_natural_language(message).await?
        };

        // Add agent response to history
        self.conversation_history.push(response.clone());
        Ok(response)
    }

    /// Check if message is a command
    fn is_command(&self, message: &str) -> bool {
        message.starts_with('/') || message.starts_with('!')
    }

    /// Process command message
    async fn process_command_message(&mut self, message: &str) -> Result<ChatMessage> {
        let command_input = message.trim_start_matches("/").trim_start_matches("!");
        let command = self.command_processor.parse_command(command_input)?;
        let response = self.command_processor.process_command(command).await?;

        let content = self.format_command_response(&response);
        let metadata = Some(MessageMetadata {
            command_type: Some(format!("{:?}", response.command_id)),
            confidence: Some(response.confidence),
            requires_approval: Some(response.requires_approval),
            auto_executed: Some(response.auto_executed),
            reasoning_trace: None,
            decision_confidence: Some(response.confidence),
        });

        Ok(ChatMessage {
            id: uuid::Uuid::new_v4().to_string(),
            role: MessageRole::Agent,
            content,
            timestamp: chrono::Utc::now().to_rfc3339(),
            metadata,
        })
    }

    /// Process natural language message with autonomous reasoning
    async fn process_natural_language(&mut self, message: &str) -> Result<ChatMessage> {
        // Step 1: Analyze intent using autonomous agent
        let intent_analysis = self.analyze_intent(message).await;
        
        // Step 2: Use self-questioning to validate understanding
        let reasoning_trace = self.perform_reasoning(message, &intent_analysis).await;
        
        // Step 3: Generate response based on reasoning
        let response_content = self.generate_intelligent_response(message, &intent_analysis, &reasoning_trace).await;
        
        // Step 4: Update autonomous agent memory
        self.update_agent_memory(message, &response_content).await;
        
        // Step 5: Create metadata with reasoning trace
        let metadata = Some(MessageMetadata {
            command_type: Some("natural_language".to_string()),
            confidence: Some(0.85),
            requires_approval: Some(false),
            auto_executed: Some(false),
            reasoning_trace: Some(reasoning_trace.clone()),
            decision_confidence: Some(0.85),
        });
        
        Ok(ChatMessage {
            id: uuid::Uuid::new_v4().to_string(),
            role: MessageRole::Agent,
            content: response_content,
            timestamp: chrono::Utc::now().to_rfc3339(),
            metadata,
        })
    }
    
    /// Analyze user intent using autonomous agent
    async fn analyze_intent(&self, message: &str) -> IntentAnalysis {
        let message_lower = message.to_lowercase();
        
        // Use autonomous agent to analyze intent
        let agent_guard = self.autonomous_agent.read().await;
        let status = agent_guard.status();
        
        let intent = if message_lower.contains("analy") || message_lower.contains("review") {
            Intent::CodeAnalysis
        } else if message_lower.contains("improv") || message_lower.contains("optim") {
            Intent::CodeImprovement
        } else if message_lower.contains("bug") || message_lower.contains("fix") || message_lower.contains("error") {
            Intent::BugFixing
        } else if message_lower.contains("generat") || message_lower.contains("create") {
            Intent::CodeGeneration
        } else if message_lower.contains("decid") || message_lower.contains("should") {
            Intent::DecisionMaking
        } else if message_lower.contains("why") || message_lower.contains("how") || message_lower.contains("explain") {
            Intent::Explanation
        } else if message_lower.contains("help") || message_lower.contains("what can") {
            Intent::HelpRequest
        } else if message_lower.contains("status") || message_lower.contains("how are") {
            Intent::StatusQuery
        } else {
            Intent::GeneralConversation
        };
        
        IntentAnalysis {
            intent,
            confidence: 0.8,
            entities: self.extract_entities(message),
            context: self.context.clone(),
            agent_knowledge_score: status.knowledge_score,
        }
    }
    
    /// Perform reasoning using self-questioning system
    async fn perform_reasoning(&mut self, message: &str, intent: &IntentAnalysis) -> Vec<String> {
        let mut reasoning_trace = Vec::new();
        
        // Create a simple logic chain for self-questioning
        let logic_chain = LogicChain {
            id: format!("logic-{}", uuid::Uuid::new_v4()),
            steps: vec![
                crate::autonomous::self_questioning::LogicStep {
                    id: "step-1".to_string(),
                    description: format!("Analyze message: {}", message),
                    premises: vec!["User message is valid input".to_string()],
                    inference_type: crate::autonomous::self_questioning::InferenceType::Inductive,
                    confidence: 0.9,
                }
            ],
            assumptions: vec![
                crate::autonomous::self_questioning::Assumption {
                    id: "assump-1".to_string(),
                    description: "User wants meaningful response".to_string(),
                    justification: "Conversation context".to_string(),
                    confidence: 0.85,
                }
            ],
            conclusions: vec![],
        };
        
        // Use self-questioning system
        match self.self_questioning.question_logic(&logic_chain) {
            Ok(result) => {
                reasoning_trace.push(format!("Logic validation: {:.2}% confidence", result.confidence_score * 100.0));
                reasoning_trace.push(format!("Validation status: {:?}", result.validation_status));
                
                // Add reasoning steps to memory
                for question in &result.questions_asked {
                    reasoning_trace.push(format!("Question: {}", question.question));
                    if let Some(answer) = &question.suggested_answer {
                        reasoning_trace.push(format!("Suggested: {}", answer));
                    }
                }
            }
            Err(_) => {
                reasoning_trace.push("Basic reasoning applied".to_string());
            }
        }
        
        // Add reasoning step to memory
        let reasoning_step = ReasoningStep {
            step_id: uuid::Uuid::new_v4().to_string(),
            thought: format!("Processed message with intent: {:?}", intent.intent),
            confidence: intent.confidence,
            timestamp: chrono::Utc::now().to_rfc3339(),
            context: intent.context.clone(),
        };
        self.reasoning_memory.push(reasoning_step);
        
        reasoning_trace
    }
    
    /// Generate intelligent response based on reasoning
    async fn generate_intelligent_response(&mut self, message: &str, intent: &IntentAnalysis, _reasoning_trace: &[String]) -> String {
        match intent.intent {
            Intent::CodeAnalysis => {
                format!("I can help you analyze code. Based on my analysis, I understand you want to review code. I can perform static analysis, check for bugs, and suggest improvements. Use: /analyze <file> for specific file analysis.")
            }
            Intent::CodeImprovement => {
                format!("I can improve your code automatically. My reasoning engine suggests this involves optimization or refactoring. I can suggest improvements, refactor code, and optimize performance. Use: /improve <file> or /optimize <file>")
            }
            Intent::BugFixing => {
                format!("I can help detect and fix bugs. My analysis indicates you're dealing with an error or bug. I can analyze the issue, suggest fixes, and help implement solutions. Use: /fix <filepath> to start debugging.")
            }
            Intent::CodeGeneration => {
                format!("I can generate code for you. Based on your request, I can create new code, implement features, or generate boilerplate. Use: /generate --description <your description> to specify what you need.")
            }
            Intent::DecisionMaking => {
                // Use decision engine for complex decision-making
                match self.make_autonomous_decision(message).await {
                    Ok(decision_result) => {
                        format!("🧠 Decision Analysis:\n\nBased on my autonomous reasoning, I've analyzed your situation.\n\nConfidence: {:.2}%\nRisk Level: {:?}\n\nRecommendation: {}\n\nReasoning: {}\n\nWould you like me to execute this decision automatically?",
                            decision_result.confidence * 100.0,
                            decision_result.risk_assessment.overall_risk,
                            decision_result.decision.description,
                            decision_result.reasoning.primary_factors.iter()
                                .map(|f| format!("- {}: {:.2}% influence", f.name, f.influence * 100.0))
                                .collect::<Vec<_>>()
                                .join("\n")
                        )
                    }
                    Err(_) => {
                        format!("I can help you make decisions using my autonomous decision engine. I can analyze options, assess risks, and recommend the best course of action. Please provide more context about the decision you need to make.")
                    }
                }
            }
            Intent::Explanation => {
                format!("I can explain concepts and code. My reasoning system can break down complex topics, provide context, and answer your questions. What specifically would you like me to explain?")
            }
            Intent::HelpRequest => {
                self.get_help_text()
            }
            Intent::StatusQuery => {
                let agent_guard = self.autonomous_agent.read().await;
                let status = agent_guard.status();
                format!("🤖 Agent Status:\nIdentity: {}\nKnowledge Score: {:.2}%\nActive Tools: {}\nAdaptation Level: {:.2}%\n\nI'm fully operational and ready to assist with autonomous reasoning and decision-making.",
                    status.identity,
                    status.knowledge_score * 100.0,
                    status.active_tools.len(),
                    status.adaptation_level * 100.0)
            }
            Intent::GeneralConversation => {
                // Use autonomous agent to generate contextual response
                let agent_guard = self.autonomous_agent.read().await;
                let insight = agent_guard.generate_insight("conversation");
                format!("I understand you're saying: \"{}\"\n\n{} My current confidence in this response is {:.2}%, based on my knowledge score of {:.2}%.",
                    message,
                    insight.summary,
                    insight.confidence * 100.0,
                    intent.agent_knowledge_score * 100.0)
            }
        }
    }
    
    /// Extract entities from message
    fn extract_entities(&self, message: &str) -> Vec<String> {
        // Simple entity extraction - can be enhanced with NLP
        let mut entities = Vec::new();
        
        // Extract file paths
        if message.contains('/') || message.contains('\\') {
            let words: Vec<&str> = message.split_whitespace().collect();
            for word in words {
                if word.contains('.') || word.contains('/') || word.contains('\\') {
                    entities.push(word.to_string());
                }
            }
        }
        
        // Extract technical terms
        let tech_terms = vec!["rust", "typescript", "react", "database", "api", "auth", "curfew"];
        for term in tech_terms {
            if message.to_lowercase().contains(term) {
                entities.push(term.to_string());
            }
        }
        
        entities
    }
    
    /// Update agent memory with interaction
    async fn update_agent_memory(&self, message: &str, response: &str) {
        let mut agent_guard = self.autonomous_agent.write().await;
        agent_guard.add_memory(
            &format!("User said: {}", message),
            "Responded with autonomous reasoning",
            &format!("Response: {}", response.chars().take(100).collect::<String>()),
        );
    }
    
    /// Make autonomous decision using decision engine
    async fn make_autonomous_decision(&mut self, message: &str) -> Result<crate::autonomous::decision_engine::DecisionResult> {
        // Create a decision from the user's message
        let decision = Decision {
            id: format!("decision-{}", uuid::Uuid::new_v4()),
            description: message.to_string(),
            decision_type: crate::autonomous::decision_engine::DecisionType::Strategic,
            options: vec![
                crate::autonomous::decision_engine::DecisionOption {
                    id: "option-1".to_string(),
                    description: "Proceed with suggested action".to_string(),
                    expected_outcomes: vec![
                        crate::autonomous::decision_engine::ExpectedOutcome {
                            description: "Successful implementation".to_string(),
                            probability: 0.7,
                            impact: crate::autonomous::decision_engine::ImpactLevel::High,
                            time_horizon: crate::autonomous::decision_engine::TimeHorizon::ShortTerm,
                        }
                    ],
                    resource_requirements: crate::autonomous::decision_engine::ResourceRequirements {
                        financial: 0.0,
                        time: 1.0,
                        personnel: 1,
                        technical: vec![],
                    },
                    estimated_probability: 0.7,
                },
                crate::autonomous::decision_engine::DecisionOption {
                    id: "option-2".to_string(),
                    description: "Request additional information".to_string(),
                    expected_outcomes: vec![
                        crate::autonomous::decision_engine::ExpectedOutcome {
                            description: "Better informed decision".to_string(),
                            probability: 0.9,
                            impact: crate::autonomous::decision_engine::ImpactLevel::Medium,
                            time_horizon: crate::autonomous::decision_engine::TimeHorizon::Immediate,
                        }
                    ],
                    resource_requirements: crate::autonomous::decision_engine::ResourceRequirements {
                        financial: 0.0,
                        time: 0.5,
                        personnel: 0,
                        technical: vec![],
                    },
                    estimated_probability: 0.9,
                },
            ],
            criteria: vec![
                crate::autonomous::decision_engine::DecisionCriteria {
                    id: "criteria-1".to_string(),
                    name: "Impact".to_string(),
                    weight: 0.6,
                    measurement_type: crate::autonomous::decision_engine::MeasurementType::Quantitative,
                },
                crate::autonomous::decision_engine::DecisionCriteria {
                    id: "criteria-2".to_string(),
                    name: "Risk".to_string(),
                    weight: 0.4,
                    measurement_type: crate::autonomous::decision_engine::MeasurementType::Probabilistic,
                },
            ],
            constraints: vec![],
            context: crate::autonomous::decision_engine::DecisionContext {
                urgency: crate::autonomous::decision_engine::UrgencyLevel::Medium,
                stakeholders: vec![],
                external_factors: vec![],
                historical_data: crate::autonomous::decision_engine::HistoricalData {
                    similar_decisions: vec![],
                    success_rate: 0.75,
                    lessons_learned: vec![],
                },
            },
        };
        
        // Use decision engine to make the decision
        let mut decision_engine = self.decision_engine.clone();
        decision_engine.make_decision(decision)
    }

    /// Format command response for chat
    fn format_command_response(&self, response: &crate::agent_interface::agent_commands::CommandResponse) -> String {
        let mut content = String::new();
        
        if response.success {
            content.push_str("✅ ");
        } else {
            content.push_str("❌ ");
        }
        
        content.push_str(&response.message);
        content.push('\n');
        
        if response.requires_approval {
            content.push_str("⚠️  Requires approval\n");
        }
        
        content.push_str(&format!("📊 Confidence: {:.2}\n", response.confidence));
        content.push_str(&format!("⏱️  Time: {}ms\n", response.execution_time_ms));
        
        if let Some(data) = &response.data {
            if let Ok(pretty) = serde_json::to_string_pretty(data) {
                content.push_str("📦 Result:\n");
                content.push_str(&pretty);
            }
        }
        
        content
    }

    /// Get help text
    fn get_help_text(&self) -> String {
        r#"🤖 Agent Commands:

Code Analysis:
/analyze <file> - Analyze code quality
/improve <file> - Improve code automatically
/fix <file> - Detect and fix bugs
/generate --desc <desc> - Generate code
/refactor <file> - Suggest refactorings
/optimize <file> - Optimize performance
/security <file> - Scan for vulnerabilities

Autonomous:
/decide --desc <desc> - Make decision
/question <logic> - Question logic
/behavior <subject> --ctx <c> - Analyze behavior

Info:
/status - Get status
/capabilities - List capabilities
/history - View history
/insights - Get learning insights

Config:
/threshold <value> - Set threshold
/mode <mode> - Set mode
/enable <feature> - Enable feature
/disable <feature> - Disable feature

Evolution:
/start - Start evolution
/stop - Stop evolution
/pause - Pause evolution
/rollback <id> - Rollback"#.to_string()
    }

    /// Get conversation history
    pub fn get_history(&self) -> &[ChatMessage] {
        &self.conversation_history
    }

    /// Clear conversation history
    pub fn clear_history(&mut self) {
        self.conversation_history.clear();
    }

    /// Set context value
    pub fn set_context(&mut self, key: String, value: String) {
        self.context.insert(key, value);
    }

    /// Get context value
    pub fn get_context(&self, key: &str) -> Option<&String> {
        self.context.get(key)
    }
}

impl Default for ChatInterface {
    fn default() -> Self {
        Self::new()
    }
}
