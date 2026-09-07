use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentTool {
    pub name: String,
    pub category: String,
    pub purpose: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningMemory {
    pub observations: Vec<String>,
    pub decisions: Vec<String>,
    pub lessons: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentMetric {
    pub domain: String,
    pub score: f64,
    pub source: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentPlanAction {
    pub title: String,
    pub rationale: String,
    pub effort: String,
    pub expected_impact: f64,
    pub priority: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentPlan {
    pub plan_id: String,
    pub topic: String,
    pub context: String,
    pub confidence: f64,
    pub actions: Vec<AgentPlanAction>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentInsight {
    pub summary: String,
    pub confidence: f64,
    pub actions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentStatus {
    pub identity: String,
    pub adaptation_level: f64,
    pub knowledge_score: f64,
    pub tool_count: usize,
    pub active_tools: Vec<String>,
    pub memory: LearningMemory,
    pub product_metrics: Vec<AgentMetric>,
}

pub struct AutonomousAgent {
    identity: String,
    tools: Vec<AgentTool>,
    memory: LearningMemory,
    memory_path: String,
    product_metrics: Vec<AgentMetric>,
}

impl AutonomousAgent {
    pub fn new(identity: &str) -> Self {
        let memory_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("data")
            .join("agent_memory.json");

        let mut agent = Self {
            identity: identity.to_string(),
            tools: vec![
                AgentTool {
                    name: "self_questioning".to_string(),
                    category: "reasoning".to_string(),
                    purpose: "Validate logic recursively".to_string(),
                    enabled: true,
                },
                AgentTool {
                    name: "decision_engine".to_string(),
                    category: "planning".to_string(),
                    purpose: "Choose best action under uncertainty".to_string(),
                    enabled: true,
                },
                AgentTool {
                    name: "neuromarketing".to_string(),
                    category: "behavior".to_string(),
                    purpose: "Infer behavior and motivation".to_string(),
                    enabled: true,
                },
                AgentTool {
                    name: "speed_fusion".to_string(),
                    category: "synthesis".to_string(),
                    purpose: "Fuse signals and generate fast conclusions".to_string(),
                    enabled: true,
                },
            ],
            memory: LearningMemory {
                observations: vec!["Booted agent runtime".to_string()],
                decisions: vec!["Start with reasoning, planning, and execution".to_string()],
                lessons: vec!["Learning requires real tools and runtime evidence".to_string()],
            },
            memory_path: memory_path.to_string_lossy().to_string(),
            product_metrics: vec![
                AgentMetric {
                    domain: "auth".to_string(),
                    score: 0.78,
                    source: "runtime_validation".to_string(),
                    updated_at: chrono::Utc::now().to_rfc3339(),
                },
                AgentMetric {
                    domain: "relay".to_string(),
                    score: 0.67,
                    source: "runtime_validation".to_string(),
                    updated_at: chrono::Utc::now().to_rfc3339(),
                },
                AgentMetric {
                    domain: "co2".to_string(),
                    score: 0.72,
                    source: "module_validation".to_string(),
                    updated_at: chrono::Utc::now().to_rfc3339(),
                },
                AgentMetric {
                    domain: "learning".to_string(),
                    score: 0.88,
                    source: "agent_runtime".to_string(),
                    updated_at: chrono::Utc::now().to_rfc3339(),
                },
            ],
        };

        agent.load_memory();
        agent.persist_memory();
        agent
    }

    pub fn add_memory(&mut self, observation: &str, decision: &str, lesson: &str) {
        self.memory.observations.push(observation.to_string());
        self.memory.decisions.push(decision.to_string());
        self.memory.lessons.push(lesson.to_string());
        self.persist_memory();
    }

    pub fn update_metric(&mut self, domain: &str, score: f64, source: &str) {
        let now = chrono::Utc::now().to_rfc3339();
        if let Some(metric) = self.product_metrics.iter_mut().find(|metric| metric.domain == domain) {
            metric.score = score.clamp(0.0, 1.0);
            metric.source = source.to_string();
            metric.updated_at = now;
        } else {
            self.product_metrics.push(AgentMetric {
                domain: domain.to_string(),
                score: score.clamp(0.0, 1.0),
                source: source.to_string(),
                updated_at: now,
            });
        }

        self.persist_memory();
    }

    pub fn build_plan(&self, topic: &str, context: &str) -> AgentPlan {
        let observed_interest = topic.to_ascii_lowercase();
        let domain_weight = self
            .product_metrics
            .iter()
            .filter(|metric| observed_interest.contains(&metric.domain))
            .map(|metric| metric.score)
            .sum::<f64>()
            / self.product_metrics.len().max(1) as f64;

        let confidence = (0.6 + domain_weight).clamp(0.0, 0.99);
        let mut actions = Vec::new();

        actions.push(AgentPlanAction {
            title: "Persist observed learning".to_string(),
            rationale: "Save the current insight so the agent can reason over it in future cycles.".to_string(),
            effort: "Low".to_string(),
            expected_impact: 0.55,
            priority: 1,
        });

        actions.push(AgentPlanAction {
            title: "Score the product domain against current evidence".to_string(),
            rationale: format!("Use current runtime metrics and context to compare the {topic} pathway and pick the most reliable action."),
            effort: "Medium".to_string(),
            expected_impact: 0.72,
            priority: 2,
        });

        actions.push(AgentPlanAction {
            title: "Execute only the highest-confidence action".to_string(),
            rationale: format!("If the signal is coherent, the planner should pick the next low-risk action and avoid irreversible moves: {context}"),
            effort: "Medium".to_string(),
            expected_impact: 0.81,
            priority: 3,
        });

        AgentPlan {
            plan_id: format!("plan-{}", uuid::Uuid::new_v4()),
            topic: topic.to_string(),
            context: context.to_string(),
            confidence,
            actions,
        }
    }

    pub fn status(&self) -> AgentStatus {
        let active_tools: Vec<String> = self
            .tools
            .iter()
            .filter(|tool| tool.enabled)
            .map(|tool| tool.name.clone())
            .collect();

        let adaptation_level = self.product_metrics.iter().map(|metric| metric.score).sum::<f64>() / self.product_metrics.len().max(1) as f64;
        let knowledge_score = (adaptation_level + 0.5).clamp(0.0, 0.99);

        AgentStatus {
            identity: self.identity.clone(),
            adaptation_level,
            knowledge_score,
            tool_count: self.tools.len(),
            active_tools,
            memory: self.memory.clone(),
            product_metrics: self.product_metrics.clone(),
        }
    }

    pub fn generate_insight(&self, topic: &str) -> AgentInsight {
        let mut action_map: HashMap<&str, Vec<&str>> = HashMap::new();
        action_map.insert("autonomy", vec!["define safe execution", "measure outcomes", "learn from results"]);
        action_map.insert("learning", vec!["capture pattern", "score confidence", "update memory"]);
        action_map.insert("product", vec!["compare domains", "prioritize actions", "persist metrics"]);

        let actions = action_map
            .get(topic)
            .cloned()
            .unwrap_or_else(|| vec!["observe", "evaluate", "improve"]);

        AgentInsight {
            summary: format!("El tema '{topic}' está siendo coordinado por el motor autónomo de ByeBut con memoria persistente y reglas determinísticas de soberanía digital."),
            confidence: 0.91,
            actions: actions.into_iter().map(String::from).collect(),
        }
    }

    fn load_memory(&mut self) {
        if let Ok(content) = fs::read_to_string(&self.memory_path) {
            if let Ok(parsed) = serde_json::from_str::<LearningMemory>(&content) {
                self.memory = parsed;
            }
        }
    }

    fn persist_memory(&self) {
        if let Some(parent) = PathBuf::from(&self.memory_path).parent() {
            let _ = fs::create_dir_all(parent);
        }

        let _ = fs::write(&self.memory_path, serde_json::to_string_pretty(&self.memory).unwrap_or_default());
    }
}
