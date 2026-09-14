//! Dialogue Gate - Intent Router for Agent Conversation
//!
//! This module implements the dialogue gate system that classifies user messages
//! into intent categories (SOCIAL, REPAIR, META, FACT, ACTION, CODE) and manages
//! conversation modes (chat, operador, codigo, silencio_datos).
//!
//! Key Features:
//! - Sub-millisecond intent classification using regex + pattern matching
//! - Mode management with explicit transitions
//! - Anti-template enforcement (no "playa + stack" dumps)
//! - Grounding control (only on-demand in CODE mode)
//! - Memory management (12-turn rolling history)

use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use regex::Regex;

/// Dialogue intent categories
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DialogueIntent {
    Social,
    Repair,
    Meta,
    Fact,
    Action,
    Code,
}

/// Conversation modes
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ConversationMode {
    Chat,
    Operator,
    Code,
    SilenceData,
    Analytical,
    Environmental,
    Financial,
    Operational,
    Conversational,
    Agentic,
    Validation,
}

impl ConversationMode {
    pub fn key(self) -> &'static str {
        match self {
            Self::Chat => "chat",
            Self::Operator => "operator",
            Self::Code => "code",
            Self::SilenceData => "silence_data",
            Self::Analytical => "analytical",
            Self::Environmental => "environmental",
            Self::Financial => "financial",
            Self::Operational => "operational",
            Self::Conversational => "conversational",
            Self::Agentic => "agentic",
            Self::Validation => "validation",
        }
    }

    pub fn tools(self) -> &'static [&'static str] {
        match self {
            Self::Analytical => &["knowledge_search", "scenario_model", "sensitivity_analysis"],
            Self::Environmental => &["co2_tracker", "impact_calculator", "evidence_ledger"],
            Self::Financial => &["valuation", "roi_calculator", "risk_analysis"],
            Self::Operational => &["filesystem", "command_executor", "workflow_scheduler"],
            Self::Conversational => &["dialogue_gate", "memory", "voice"],
            Self::Agentic => &["tool_registry", "agent_orchestrator", "policy_gate"],
            Self::Validation => &["evidence_ledger", "security_scanner", "test_runner"],
            Self::Code => &["code_inspector", "code_generator", "command_executor"],
            Self::Operator => &["status", "policy_gate", "approved_actions"],
            Self::SilenceData => &["data_pipeline", "evidence_ledger"],
            Self::Chat => &["dialogue_gate", "memory"],
        }
    }

    pub fn evidence_level(self) -> &'static str {
        match self {
            Self::Validation | Self::Environmental => "validated",
            Self::Financial | Self::Analytical => "inferred",
            Self::Agentic | Self::Operational | Self::Code => "observed",
            Self::Conversational | Self::Chat | Self::Operator | Self::SilenceData => "observed",
        }
    }
}

/// Dialogue gate result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DialogueGateResult {
    pub intent: DialogueIntent,
    pub mode: ConversationMode,
    pub confidence: f32,
    pub requires_grounding: bool,
    pub requires_tool: bool,
    pub interpretation: DialogueInterpretation,
}

/// Explainable interpretation layer for messages that contain implicit or mixed intent.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DialogueInterpretation {
    pub inferred_goal: String,
    pub alternative_intents: Vec<DialogueIntent>,
    pub ambiguity: f32,
    pub coherence: f32,
    pub needs_clarification: bool,
    pub clarification_question: Option<String>,
    pub signals: Vec<String>,
}

impl Default for DialogueInterpretation {
    fn default() -> Self {
        Self {
            inferred_goal: String::new(),
            alternative_intents: Vec::new(),
            ambiguity: 0.0,
            coherence: 1.0,
            needs_clarification: false,
            clarification_question: None,
            signals: Vec::new(),
        }
    }
}

/// Agent state — solo cita cifras si el campo es Some
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentState {
    pub mode: ConversationMode,
    pub sentry: Option<String>,
    pub kill_switch: Option<String>,
    pub tokens_saved: Option<u64>,
    pub consumer_tps: Option<u32>,
    pub devices_online: Option<u32>,
    pub co2_week_kg: Option<f32>,
    pub last_tool: Option<String>,
    pub last_tool_ok: bool,
}

impl Default for AgentState {
    fn default() -> Self {
        Self {
            mode: ConversationMode::Chat,
            sentry: None,
            kill_switch: None,
            tokens_saved: None,
            consumer_tps: None,
            devices_online: None,
            co2_week_kg: None,
            last_tool: None,
            last_tool_ok: false,
        }
    }
}

/// LEGACY: ConversationState (deprecated, use AgentState)
/// Kept for backwards compatibility with existing code
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversationState {
    pub mode: ConversationMode,
    pub sentry: String,
    pub kill_switch: String,
    pub tokens_saved: u32,
    pub consumer_tps: u32,
    pub devices: Option<Vec<String>>,
    pub co2_week_kg: Option<f64>,
    pub last_tool: Option<String>,
    pub last_tool_ok: bool,
    pub repair_count: u32,
}

impl Default for ConversationState {
    fn default() -> Self {
        Self {
            mode: ConversationMode::Chat,
            sentry: "armed".to_string(),
            kill_switch: "off".to_string(),
            tokens_saved: 0,
            consumer_tps: 1500,
            devices: None,
            co2_week_kg: None,
            last_tool: None,
            last_tool_ok: false,
            repair_count: 0,
        }
    }
}

impl From<AgentState> for ConversationState {
    fn from(state: AgentState) -> Self {
        Self {
            mode: state.mode,
            sentry: state.sentry.unwrap_or_else(|| "unknown".to_string()),
            kill_switch: state.kill_switch.unwrap_or_else(|| "unknown".to_string()),
            tokens_saved: state.tokens_saved.unwrap_or(0) as u32,
            consumer_tps: state.consumer_tps.unwrap_or(1500),
            devices: state.devices_online.map(|count| {
                (0..count).map(|i| format!("device-{}", i)).collect()
            }),
            co2_week_kg: state.co2_week_kg.map(|v| v as f64),
            last_tool: state.last_tool,
            last_tool_ok: state.last_tool_ok,
            repair_count: 0,
        }
    }
}

/// Conversation turn for memory
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversationTurn {
    pub role: String,
    pub content: String,
    pub timestamp: String,
}

/// Dialogue gate classifier
pub struct DialogueGate {
    current_mode: ConversationMode,
    conversation_history: VecDeque<ConversationTurn>,
    last_user_message: Option<String>,
    repair_count: u32,
    
    // Regex patterns for classification
    social_patterns: Vec<Regex>,
    repair_patterns: Vec<Regex>,
    meta_patterns: Vec<Regex>,
    fact_patterns: Vec<Regex>,
    action_patterns: Vec<Regex>,
    code_patterns: Vec<Regex>,
}

impl DialogueGate {
    pub fn new() -> Self {
        Self {
            current_mode: ConversationMode::Chat,
            conversation_history: VecDeque::with_capacity(12),
            last_user_message: None,
            repair_count: 0,
            
            // SOCIAL patterns (saludos, cháchara)
            social_patterns: vec![
                Regex::new(r"(?i)^(hola|holis|buenas|qué tal|que tal|cómo estás|como estas|cómo estamos|como estamos|todo bien|eh|che)\b").unwrap(),
                Regex::new(r"(?i)^(gracias|genial|excelente|bien|ok|vale|perfecto|dale)").unwrap(),
                Regex::new(r"(?i)\b(y vos|y tu|¿y vos\?)\b").unwrap(),
            ],
            
            // REPAIR patterns (frustración, correcciones)
            repair_patterns: vec![
                Regex::new(r"(?i)(no nos estamos entendiendo|te estoy preguntando|respóndeme|respondeme|por dios|mi amigo|estás entendiendo|estas entendiendo)").unwrap(),
                Regex::new(r"(?i)(no te pregunté|no te pregunte|no me digas|déjame hablar|dejame hablar|escuchame|escúchame)").unwrap(),
                Regex::new(r"(?i)(parece que no|no entend[eé]s|mal interpretaste)").unwrap(),
                Regex::new(r"(?i)(no quiero que me sugieras|no quiero sugerencias|no me digas qué hacer|deja de sugerir)").unwrap(),
            ],
            
            // META patterns (cambio de modo, meta-conversación, capacidades)
            meta_patterns: vec![
                Regex::new(r"(?i)(conversaci[oó]n|di[aá]logo coherente|habl[aá] normal|modo chat|modo operador|no dumps|c[oó]mo funcion[aá]s)").unwrap(),
                Regex::new(r"(?i)(qu[eé] modos ten[eé]s|cambiar modo|modo c[oó]digo|silencio datos)").unwrap(),
                Regex::new(r"(?i)(mantener (un |una )?(conversaci[oó]n|di[aá]logo))").unwrap(),
                Regex::new(r"(?i)(cu[aá]les son tus capacidades|qu[eé] puedes hacer|qu[eé] sab[eé]s hacer|tu capacidad|tus habilidades)").unwrap(),
                Regex::new(r"(?i)(pod[eé]s hacer|pod[eé]as ejecutar|qu[eé] pod[eé]s|puedes ejecutar)").unwrap(),
                Regex::new(r"(?i)(qu[eé] es lo que necesitamos|c[oó]mo entrenarlo|c[oó]mo hacerlo funcionar|c[oó]mo mejorarlo)").unwrap(),
            ],
            
            // FACT patterns (preguntas de estado)
            fact_patterns: vec![
                Regex::new(r"(?i)(cu[aá]ntos? dispositivos?|estado|co2|huella|sentry|kill-?switch|tokens?|cu[aá]nt[oa])").unwrap(),
                Regex::new(r"(?i)(cu[aá]l es|qu[eé] es|dime el estado|est[aá] activ[oa]|verificar estado)").unwrap(),
                Regex::new(r"(?i)\b(hay|tenemos|tiene)\b.*(dispositivos?|devices?|kg|ahorro)").unwrap(),
                Regex::new(r"(?i)(chequear el repo|mirar el c[oó]digo|ver el c[oó]digo|inspeccionar c[oó]digo)").unwrap(),
                Regex::new(r"(?i)(nuestro repositorio|nuestra carpeta|nuestro c[oó]digo|nuestro proyecto)").unwrap(),
                Regex::new(r"(?i)(qu[eé] hay|qu[eé] tenemos|c[oó]mo est[aá]|c[oó]mo est[aá]n las cosas)").unwrap(),
            ],
            
            // ACTION patterns (comandos operativos)
            action_patterns: vec![
                Regex::new(r"(?i)(aplic[aá]|activar|desactivar|ejecutar|sync_?|kill|bloquear|toque de queda|detener|iniciar)").unwrap(),
                Regex::new(r"(?i)(correr|ejecuta acci[oó]n|realizar|hacer que|forzar|aplicar)").unwrap(),
            ],
            
            // CODE patterns (inspección, mejora de código)
            code_patterns: vec![
                Regex::new(r"(?i)(inspeccionar c[oó]digo|refactor|d[oó]nde est[aá]|m[oó]dulo|archivo|bug|lint|migraci[oó]n|mejorar c[oó]digo)").unwrap(),
                Regex::new(r"(?i)(ver c[oó]digo|analizar c[oó]digo|revisar c[oó]digo|auditar c[oó]digo|code review)").unwrap(),
                Regex::new(r"(?i)(quiero (ver|mirar|revisar|inspeccionar))").unwrap(),
                Regex::new(r"(?i)(chequear todo el repo|revisar todo|an[aá]lisis completo|auditar completo)").unwrap(),
            ],
        }
    }
    
    /// Classify user message into intent
    pub fn classify(&mut self, message: &str) -> DialogueGateResult {
        let message_lower = message.to_lowercase();
        let message_len = message.len();

        let result = if self.check_repair(&message_lower) {
            self.repair_count += 1;
            DialogueGateResult {
                intent: DialogueIntent::Repair,
                mode: self.current_mode,
                confidence: 0.9,
                requires_grounding: false,
                requires_tool: false,
                interpretation: DialogueInterpretation::default(),
            }
        } else if self.check_meta(&message_lower) {
            DialogueGateResult {
                intent: DialogueIntent::Meta,
                mode: self.current_mode,
                confidence: 0.85,
                requires_grounding: false,
                requires_tool: false,
                interpretation: DialogueInterpretation::default(),
            }
        } else if self.check_action(&message_lower) {
            DialogueGateResult {
                intent: DialogueIntent::Action,
                mode: ConversationMode::Operator,
                confidence: 0.9,
                requires_grounding: false,
                requires_tool: true,
                interpretation: DialogueInterpretation::default(),
            }
        } else if self.check_code(&message_lower) {
            DialogueGateResult {
                intent: DialogueIntent::Code,
                mode: ConversationMode::Code,
                confidence: 0.85,
                requires_grounding: true,
                requires_tool: false,
                interpretation: DialogueInterpretation::default(),
            }
        } else if self.check_social(&message_lower) {
            DialogueGateResult {
                intent: DialogueIntent::Social,
                mode: ConversationMode::Chat,
                confidence: 0.75,
                requires_grounding: false,
                requires_tool: false,
                interpretation: DialogueInterpretation::default(),
            }
        } else if self.check_fact(&message_lower) {
            DialogueGateResult {
                intent: DialogueIntent::Fact,
                mode: ConversationMode::Operator,
                confidence: 0.8,
                requires_grounding: false,
                requires_tool: true,
                interpretation: DialogueInterpretation::default(),
            }
        } else if message_len < 80 {
            DialogueGateResult {
                intent: DialogueIntent::Social,
                mode: ConversationMode::Chat,
                confidence: 0.5,
                requires_grounding: false,
                requires_tool: false,
                interpretation: DialogueInterpretation::default(),
            }
        } else {
            DialogueGateResult {
                intent: DialogueIntent::Social,
                mode: ConversationMode::Chat,
                confidence: 0.5,
                requires_grounding: false,
                requires_tool: false,
                interpretation: DialogueInterpretation::default(),
            }
        };

        self.interpret_result(result, &message_lower)
    }

    fn interpret_result(&self, mut result: DialogueGateResult, message: &str) -> DialogueGateResult {
        let clause_count = message.matches(" y ").count()
            + message.matches(" pero ").count()
            + message.matches(" además ").count()
            + message.matches(" tambien ").count()
            + message.matches(" también ").count();
        let has_vague_reference = ["eso", "esto", "lo que sea", "bla", "más o menos"]
            .iter()
            .any(|term| message.contains(term));
        let has_competing_goals = ["quiero", "necesito", "hacé", "hace", "implement", "explic"]
            .iter()
            .filter(|term| message.contains(**term))
            .count() > 1;
        let has_question = message.contains('?') || message.contains("por qué") || message.contains("cómo ");

        let mut signals = Vec::new();
        if clause_count > 1 {
            signals.push("multiple_clauses".to_string());
        }
        if has_vague_reference {
            signals.push("vague_reference".to_string());
        }
        if has_competing_goals {
            signals.push("competing_goals".to_string());
        }
        if has_question {
            signals.push("question_form".to_string());
        }

        let ambiguity = (if clause_count > 1 { 0.25 } else { 0.0 })
            + (if has_vague_reference { 0.25 } else { 0.0 })
            + (if has_competing_goals { 0.25 } else { 0.0 })
            + (if result.confidence < 0.6 { 0.2 } else { 0.0 });
        let coherence = (1.0 - (clause_count.saturating_sub(1) as f32 * 0.08)).clamp(0.0, 1.0);
        let needs_clarification = ambiguity >= 0.5 || result.confidence < 0.55;

        let alternative_intents = if has_competing_goals {
            vec![DialogueIntent::Meta, DialogueIntent::Code]
        } else if has_question && result.intent == DialogueIntent::Social {
            vec![DialogueIntent::Fact, DialogueIntent::Meta]
        } else {
            Vec::new()
        };

        let inferred_goal = match result.intent {
            DialogueIntent::Action => "ejecutar o modificar algo".to_string(),
            DialogueIntent::Code => "inspeccionar o mejorar código".to_string(),
            DialogueIntent::Fact => "obtener un dato verificable".to_string(),
            DialogueIntent::Meta => "ajustar la forma de colaboración o interpretación".to_string(),
            DialogueIntent::Repair => "reparar un malentendido y volver al hilo".to_string(),
            DialogueIntent::Social => "mantener una conversación".to_string(),
        };

        result.interpretation = DialogueInterpretation {
            inferred_goal,
            alternative_intents,
            ambiguity,
            coherence,
            needs_clarification,
            clarification_question: needs_clarification.then(|| {
                "¿Querés que primero interprete la intención, explique el problema o ejecute un cambio?".to_string()
            }),
            signals,
        };
        result
    }
    
    /// Set conversation mode explicitly
    pub fn set_mode(&mut self, mode: ConversationMode) {
        self.current_mode = mode;
    }
    
    /// Get current mode
    pub fn get_mode(&self) -> ConversationMode {
        self.current_mode
    }
    
    /// Get repair count
    pub fn get_repair_count(&self) -> u32 {
        self.repair_count
    }
    
    /// Add turn to conversation history
    pub fn add_turn(&mut self, role: &str, content: &str) {
        let turn = ConversationTurn {
            role: role.to_string(),
            content: content.to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
        };
        
        self.conversation_history.push_back(turn);
        
        // Keep only last 12 turns
        if self.conversation_history.len() > 12 {
            self.conversation_history.pop_front();
        }
        
        if role == "user" {
            self.last_user_message = Some(content.to_string());
        }
    }
    
    /// Get conversation history
    pub fn get_history(&self) -> Vec<ConversationTurn> {
        self.conversation_history.iter().cloned().collect()
    }
    
    /// Clear conversation history
    pub fn clear_history(&mut self) {
        self.conversation_history.clear();
        self.last_user_message = None;
        self.repair_count = 0;
    }
    
    /// Check if user is repeating the same message (repair signal)
    fn check_repair(&self, message: &str) -> bool {
        // Check explicit repair patterns
        for pattern in &self.repair_patterns {
            if pattern.is_match(message) {
                return true;
            }
        }
        
        // Check if user is repeating the same message within 2 turns
        if let Some(last_msg) = &self.last_user_message {
            if message == last_msg || message.contains(last_msg) {
                return true;
            }
        }
        
        false
    }
    
    fn check_meta(&self, message: &str) -> bool {
        for pattern in &self.meta_patterns {
            if pattern.is_match(message) {
                return true;
            }
        }
        false
    }
    
    fn check_action(&self, message: &str) -> bool {
        for pattern in &self.action_patterns {
            if pattern.is_match(message) {
                return true;
            }
        }
        false
    }
    
    fn check_code(&self, message: &str) -> bool {
        for pattern in &self.code_patterns {
            if pattern.is_match(message) {
                return true;
            }
        }
        false
    }
    
    fn check_fact(&self, message: &str) -> bool {
        for pattern in &self.fact_patterns {
            if pattern.is_match(message) {
                return true;
            }
        }
        false
    }
    
    fn check_social(&self, message: &str) -> bool {
        for pattern in &self.social_patterns {
            if pattern.is_match(message) {
                return true;
            }
        }
        false
    }
}

impl Default for DialogueGate {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_social_classification() {
        let mut gate = DialogueGate::new();
        let result = gate.classify("Hola qué tal");
        assert_eq!(result.intent, DialogueIntent::Social);
        assert_eq!(result.mode, ConversationMode::Chat);
        assert!(!result.requires_grounding);
        assert!(!result.requires_tool);
    }
    
    #[test]
    fn test_social_short_message() {
        let mut gate = DialogueGate::new();
        let result = gate.classify("hola");
        assert_eq!(result.intent, DialogueIntent::Social);
    }
    
    #[test]
    fn test_priority_repair_over_social() {
        let mut gate = DialogueGate::new();
        // Even if starts with "hola", repair patterns take priority
        let result = gate.classify("hola te estoy preguntando algo");
        assert_eq!(result.intent, DialogueIntent::Repair);
    }
    
    #[test]
    fn test_repair_classification() {
        let mut gate = DialogueGate::new();
        let result = gate.classify("parece que no nos estamos entendiendo mi amigo");
        assert_eq!(result.intent, DialogueIntent::Repair);
        assert_eq!(result.confidence, 0.9);
    }
    
    #[test]
    fn test_repair_priority() {
        let mut gate = DialogueGate::new();
        // Repair has higher priority than everything
        let result = gate.classify("no te pregunté por el código, respóndeme");
        assert_eq!(result.intent, DialogueIntent::Repair);
    }
    
    #[test]
    fn test_meta_classification() {
        let mut gate = DialogueGate::new();
        let result = gate.classify("podemos mantener una conversación coherente normal");
        assert_eq!(result.intent, DialogueIntent::Meta);
    }
    
    #[test]
    fn test_action_classification() {
        let mut gate = DialogueGate::new();
        let result = gate.classify("aplicar regla de toque de queda");
        assert_eq!(result.intent, DialogueIntent::Action);
        assert_eq!(result.mode, ConversationMode::Operator);
        assert!(result.requires_tool);
    }

    #[test]
    fn exposes_domain_modes_as_stable_runtime_profiles() {
        assert_eq!(ConversationMode::Environmental.key(), "environmental");
        assert!(ConversationMode::Environmental.tools().contains(&"co2_tracker"));
        assert_eq!(ConversationMode::Financial.evidence_level(), "inferred");
        assert!(ConversationMode::Validation.tools().contains(&"evidence_ledger"));
        assert_eq!(ConversationMode::Agentic.key(), "agentic");
    }
    
    #[test]
    fn test_code_classification() {
        let mut gate = DialogueGate::new();
        let result = gate.classify("quiero inspeccionar el código del proyecto");
        assert_eq!(result.intent, DialogueIntent::Code);
        assert_eq!(result.mode, ConversationMode::Code);
        assert!(result.requires_grounding);
    }
    
    #[test]
    fn test_fact_classification() {
        let mut gate = DialogueGate::new();
        let result = gate.classify("cuántos dispositivos hay activos");
        assert_eq!(result.intent, DialogueIntent::Fact);
        assert!(result.requires_tool);
    }
    
    #[test]
    fn test_fact_co2_question() {
        let mut gate = DialogueGate::new();
        let result = gate.classify("¿Cuánto CO2 ahorramos esta semana?");
        assert_eq!(result.intent, DialogueIntent::Fact);
    }
    
    #[test]
    fn test_conversation_history() {
        let mut gate = DialogueGate::new();
        gate.add_turn("user", "Hola");
        gate.add_turn("agent", "Hola, ¿qué tal?");
        gate.add_turn("user", "Bien, ¿y vos?");
        
        let history = gate.get_history();
        assert_eq!(history.len(), 3);
    }
    
    #[test]
    fn test_history_limit() {
        let mut gate = DialogueGate::new();
        for i in 0..15 {
            gate.add_turn("user", &format!("Mensaje {}", i));
        }
        
        let history = gate.get_history();
        assert_eq!(history.len(), 12); // Should keep only last 12
    }
    
    #[test]
    fn test_mode_change() {
        let mut gate = DialogueGate::new();
        assert_eq!(gate.get_mode(), ConversationMode::Chat);
        
        gate.set_mode(ConversationMode::Operator);
        assert_eq!(gate.get_mode(), ConversationMode::Operator);
    }

    #[test]
    fn interprets_divergent_request_with_explicit_signals() {
        let mut gate = DialogueGate::new();
        let result = gate.classify(
            "Quiero que entiendas esto y además implementes lo que sea, pero primero explicame por qué.",
        );

        assert!(result.interpretation.ambiguity >= 0.5);
        assert!(result.interpretation.coherence < 1.0);
        assert!(result.interpretation.needs_clarification);
        assert!(result.interpretation.signals.contains(&"competing_goals".to_string()));
        assert!(result.interpretation.clarification_question.is_some());
    }

    #[test]
    fn keeps_clear_code_request_without_clarification() {
        let mut gate = DialogueGate::new();
        let result = gate.classify("Inspeccionar el módulo de diálogo y agregar un test");

        assert_eq!(result.intent, DialogueIntent::Code);
        assert!(!result.interpretation.needs_clarification);
        assert_eq!(result.interpretation.inferred_goal, "inspeccionar o mejorar código");
    }
}