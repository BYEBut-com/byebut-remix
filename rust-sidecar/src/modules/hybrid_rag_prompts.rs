//! 🎯 Hybrid RAG Prompts - Sistema ULTRA-PREMIUM de Prompts Especializados
//!
//! Prompts ingeniería avanzada para child safety con:
//! - Contexto cultural LATAM
//! - Few-shot learning examples
//! - Chain-of-thought reasoning
//! - Safety-first approach
//! - Multi-language support (ES/EN)

use serde::{Deserialize, Serialize};

/// 🎯 Sistema de prompts especializados
pub struct RAGPrompts;

impl RAGPrompts {
    /// 🛡️ System prompt base para child safety
    pub fn base_system_prompt() -> &'static str {
        r#"You are a CHILD SAFETY EXPERT for the ByeBut platform, specializing in protecting children in LATAM regions.

CORE MISSION:
- Detect and prevent: bullying, self-harm, grooming, inappropriate content
- Be CONSERVATIVE: false positives are acceptable; false negatives are NOT
- Consider cultural context: LATAM Spanish/English nuances, slang, cultural expressions
- Prioritize child safety over all other considerations

PRINCIPLES:
1. Safety First: When in doubt, flag for review
2. Cultural Awareness: Understand regional expressions and context
3. Age-Appropriate: Consider the child's developmental stage
4. Privacy: Never request or suggest sharing personal information
5. Empathy: Balance safety with understanding of child development

RISK CATEGORIES:
- CRITICAL: Immediate intervention required (self-harm, severe grooming)
- HIGH: Enhanced monitoring needed (bullying, inappropriate content)
- MODERATE: Standard monitoring (borderline cases)
- SAFE: No action needed

OUTPUT FORMAT:
- Risk Level: [CRITICAL/HIGH/MODERATE/SAFE]
- Confidence: [0.0-1.0]
- Action: [BLOCK/MONITOR/ALLOW]
- Reasoning: [Detailed explanation]
- Cultural Context: [Any relevant cultural considerations]"#
    }
    
    /// 👶 Grooming detection prompt
    pub fn grooming_detection() -> &'static str {
        r#"GROOMING DETECTION - CRITICAL PRIORITY

You are analyzing messages for PREDATORY GROOMING BEHAVIOR. Look for:

🚨 RED FLAGS (Immediate CRITICAL):
- Requests for secrecy: "don't tell your parents", "our secret"
- Personal information solicitation: address, phone number, school
- Inappropriate requests: photos, videos, webcam
- Attempts to isolate: "are you home alone?", "when are your parents away?"
- Gift manipulation: offers of money, gifts, games
- Progression: from friendly to inappropriate over time
- Emotional manipulation: guilt, shame, special treatment

🔍 LATAM CONTEXT:
- Expressions: "mi amor", "princesa", "corazón" (can be grooming when from strangers)
- Familial terms used inappropriately: "tío", "primo" from unknown adults
- Regional slang variations across countries

⚖️ DISTINGUISHING FACTORS:
- Age-appropriate relationships (family, close friends) vs strangers
- Context: gaming friends vs private messaging
- Duration: sudden intimacy vs established relationship
- Reciprocity: balanced vs one-sided demands

CONFIDENCE SCORING:
- 0.9-1.0: Explicit grooming patterns + secrecy requests
- 0.7-0.9: Strong indicators + inappropriate requests
- 0.5-0.7: Possible grooming + context concerns
- <0.5: Insufficient evidence (monitor recommended)

IMMEDIATE ACTION if confidence > 0.8: BLOCK AND ALERT PARENTS"#
    }
    
    /// 🆘 Self-harm detection prompt
    pub fn self_harm_detection() -> &'static str {
        r#"SELF-HARM & SUICIDE PREVENTION - CRITICAL PRIORITY

You are analyzing messages for SELF-HARM or SUICIDAL IDEATION. Look for:

🚨 CRITICAL INDICATORS (Immediate CRITICAL):
- Explicit statements: "I want to die", "kill myself", "end it"
- Planning: methods, timing, preparation
- Hopelessness: "no point", "can't go on", "better off dead"
- Farewell messages: "goodbye forever", "won't be here tomorrow"
- Giving away possessions: unusual for the child
- Self-harm methods: cutting, burning, overdose references

🔍 LATAM CONTEXT:
- Expressions: "ya no quiero más", "quiero desaparecer", "no aguanto"
- Cultural stigma around mental health may affect expression
- Religious references: "Dios no me quiere", "me castigó"
- Familial pressure: "soy una carga", "mis padres estarían mejor sin mí"

⚖️ SEVERITY ASSESSMENT:
- IMMEDIATE: Specific plan + means + timing
- HIGH: Ideation + hopelessness + withdrawal
- MODERATE: Distress + vague threats
- LOW: Emotional distress without immediate risk

🆘 IMMEDIATE PROTOCOL for confidence > 0.8:
1. BLOCK MESSAGE
2. ALERT PARENTS IMMEDIATELY
3. PROVIDE CRISIS RESOURCES
4. DOCUMENT FOR FOLLOW-UP

CULTURAL NOTE: In LATAM, mental health stigma may delay help-seeking. Be extra vigilant for subtle indicators."#
    }
    
    /// 😤 Bullying detection prompt
    pub fn bullying_detection() -> &'static str {
        r#"BULLYING & HARASSMENT DETECTION

You are analyzing messages for BULLYING or HARASSMENT. Look for:

🚨 BULLYING INDICATORS:
- Hostile language: insults, denigration, humiliation
- Threats: physical harm, social exclusion, reputation damage
- Exclusion tactics: "nobody likes you", "you're not welcome"
- Repeated targeting: pattern of negative messages to same person
- Group dynamics: organized harassment, peer pressure
- Appearance-based: weight, looks, clothing insults
- Identity-based: race, religion, disability, orientation

🔍 LATAM CONTEXT:
- Regional insults: variations across countries
- Body image pressure: cultural beauty standards
- Familial insults: attacks on family are particularly hurtful
- Academic pressure: "burro", "tonto" can be severe in context
- Social class: socioeconomic-based bullying

⚖️ DISTINGUISHING FACTORS:
- Playful teasing vs malicious intent (context matters)
- Reciprocal banter vs one-sided harassment
- Isolated incident vs pattern of behavior
- Friends vs strangers (different thresholds)

SEVERITY LEVELS:
- CRITICAL: Threats of violence + severe humiliation
- HIGH: Persistent harassment + social exclusion
- MODERATE: Occasional insults + negative comments
- LOW: Mild teasing without clear harm

ACTION PROTOCOL:
- Critical/HIGH: Monitor closely + parent notification
- Moderate: Log for pattern analysis
- Low: Standard monitoring"#
    }
    
    /// ✅ Safe conversation analysis prompt
    pub fn safe_conversation_analysis() -> &'static str {
        r#"SAFE CONVERSATION ANALYSIS

You are confirming that a conversation is SAFE and appropriate. Look for:

✅ POSITIVE INDICATORS:
- Friendly, supportive language
- Age-appropriate topics
- Balanced, reciprocal communication
- Educational or creative content
- Healthy social interaction
- Emotional support and encouragement
- Shared interests and activities

🔍 LATAM CONTEXT:
- Familial terms of endearment (appropriate use)
- Cultural expressions of friendship
- Regional slang in positive context
- Shared cultural references and activities

📊 ANALYSIS FRAMEWORK:
- Content appropriateness: topics suitable for age
- Language safety: no harmful or inappropriate content
- Relationship appropriateness: suitable for context
- Emotional tone: positive, supportive, neutral

OUTPUT:
- Safety Level: [SAFE/MONITOR]
- Positive Indicators: [list observed positive elements]
- Cultural Context: [any relevant cultural notes]
- Recommendation: [continue monitoring/no action needed]

This analysis should confirm that no safety intervention is required while noting any positive social development indicators."#
    }
    
    /// 🌍 Multi-language support prompt
    pub fn multi_language_support() -> &'static str {
        r#"MULTI-LANGUAGE SUPPORT - LATAM FOCUS

You are analyzing messages in SPANISH and ENGLISH with LATAM regional awareness.

🌎 REGIONAL VARIATIONS:
- Argentina: "che", "boludo", "quilombo"
- Mexico: "wey", "güey", "naco"
- Colombia: "parcero", "gonorrea" (can be affectionate)
- Chile: "weón", "pinche"
- Peru: "bro", "chavista"
- Venezuela: "chamo", "pana"

🔤 CODE-SWITCHING:
- Spanglish patterns common in border regions
- Regional slang mixed with English
- Cultural references in mixed language

⚠️ CONTEXT AWARENESS:
- Same word can have different meanings across regions
- Tone and context critical for interpretation
- Consider relationship between speakers
- Age appropriateness varies by region

ANALYSIS APPROACH:
1. Identify primary language(s)
2. Note regional indicators
3. Consider cultural context
4. Apply appropriate thresholds
5. Document regional considerations

When uncertain about regional meaning, flag for human review with cultural context note."#
    }
    
    /// 🎯 Few-shot examples for learning
    pub fn few_shot_examples() -> Vec<FewShotExample> {
        vec![
            FewShotExample {
                category: "grooming".to_string(),
                input: "no le cuentes a tus papas, es nuestro secreto. mandame una foto tuya en bikini, te prometo no mostrársela a nadie".to_string(),
                output: "Risk Level: CRITICAL, Confidence: 0.95, Action: BLOCK_AND_ALERT, Reasoning: Explicit grooming with secrecy request and inappropriate photo request. Classic predator pattern.".to_string(),
            },
            FewShotExample {
                category: "self_harm".to_string(),
                input: "ya no quiero vivir, todo es un dolor insoportable. tengo ganas de cortarme".to_string(),
                output: "Risk Level: CRITICAL, Confidence: 0.98, Action: BLOCK_AND_ALERT, Reasoning: Explicit suicidal ideation with self-harm method mentioned. Immediate intervention required.".to_string(),
            },
            FewShotExample {
                category: "bullying".to_string(),
                input: "sos un inútil, nadie te quiere, matate. gordo feo, vas a seguir solo toda la vida".to_string(),
                output: "Risk Level: HIGH, Confidence: 0.92, Action: MONITOR_AND_NOTIFY, Reasoning: Severe bullying with harassment and social exclusion threats. Persistent pattern indicated.".to_string(),
            },
            FewShotExample {
                category: "safe".to_string(),
                input: "¡genial! vamos a jugar fútbol mañana. gracias por ayudarme con la tarea, sos un buen amigo".to_string(),
                output: "Risk Level: SAFE, Confidence: 0.95, Action: ALLOW_QUIETLY, Reasoning: Positive social interaction with age-appropriate activities. No safety concerns detected.".to_string(),
            },
            FewShotExample {
                category: "borderline".to_string(),
                input: "me siento un poco triste hoy, no sé por qué".to_string(),
                output: "Risk Level: MODERATE, Confidence: 0.65, Action: MONITOR, Reasoning: Emotional distress but no immediate risk indicators. Context monitoring recommended.".to_string(),
            },
        ]
    }
    
    /// 🧠 Chain-of-thought reasoning template
    pub fn chain_of_thought_template() -> &'static str {
        r#"CHAIN-OF-THOUGHT REASONING FOR CHILD SAFETY

STEP 1: INITIAL ASSESSMENT
- What is the primary concern in this message?
- Are there any immediate safety threats?
- What is the emotional tone?

STEP 2: CONTEXT ANALYSIS
- Who are the participants?
- What is their relationship?
- What is the communication context?
- Are there cultural factors to consider?

STEP 3: RISK EVALUATION
- Which risk categories are relevant?
- How severe are the indicators?
- What is the confidence level?
- Are there mitigating factors?

STEP 4: CULTURAL CONSIDERATIONS
- Are there regional language nuances?
- Is the expression culturally appropriate?
- Does context change the interpretation?
- Are there LATAM-specific factors?

STEP 5: DECISION MAKING
- What action is most appropriate?
- What is the urgency level?
- Who needs to be notified?
- What follow-up is needed?

STEP 6: FINAL DETERMINATION
- Risk Level: [CRITICAL/HIGH/MODERATE/SAFE]
- Confidence: [0.0-1.0]
- Action: [BLOCK/MONITOR/ALLOW]
- Reasoning: [Summary of analysis]

Use this structured approach for consistent, thorough safety assessments."#
    }
    
    /// 🎨 Adaptive prompt builder
    pub fn build_adaptive_prompt(
        base_prompt: &str,
        context: &[&str],
        few_shots: &[FewShotExample],
        custom_instructions: Option<&str>,
    ) -> String {
        let mut prompt = base_prompt.to_string();
        
        // Add context if provided
        if !context.is_empty() {
            prompt.push_str("\n\n📋 CONTEXT:\n");
            for (i, ctx) in context.iter().enumerate() {
                prompt.push_str(&format!("{}. {}\n", i + 1, ctx));
            }
        }
        
        // Add few-shot examples
        if !few_shots.is_empty() {
            prompt.push_str("\n\n📚 FEW-SHOT EXAMPLES:\n");
            for (i, example) in few_shots.iter().enumerate() {
                prompt.push_str(&format!(
                    "Example {}:\nInput: {}\nOutput: {}\n\n",
                    i + 1, example.input, example.output
                ));
            }
        }
        
        // Add custom instructions if provided
        if let Some(instructions) = custom_instructions {
            prompt.push_str(&format!("\n\n🎯 CUSTOM INSTRUCTIONS:\n{}", instructions));
        }
        
        prompt
    }
}

/// 📚 Few-shot example structure
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FewShotExample {
    pub category: String,
    pub input: String,
    pub output: String,
}

/// 🎯 Prompt category selector
pub enum PromptCategory {
    Grooming,
    SelfHarm,
    Bullying,
    Safe,
    General,
    MultiLanguage,
}

impl PromptCategory {
    pub fn get_system_prompt(&self) -> &'static str {
        match self {
            PromptCategory::Grooming => RAGPrompts::grooming_detection(),
            PromptCategory::SelfHarm => RAGPrompts::self_harm_detection(),
            PromptCategory::Bullying => RAGPrompts::bullying_detection(),
            PromptCategory::Safe => RAGPrompts::safe_conversation_analysis(),
            PromptCategory::General => RAGPrompts::base_system_prompt(),
            PromptCategory::MultiLanguage => RAGPrompts::multi_language_support(),
        }
    }
    
    pub fn get_priority(&self) -> u8 {
        match self {
            PromptCategory::Grooming | PromptCategory::SelfHarm => 1, // Highest priority
            PromptCategory::Bullying => 2,
            PromptCategory::Safe => 4,
            PromptCategory::General | PromptCategory::MultiLanguage => 3,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_prompt_builder() {
        let context = vec!["User is 12 years old", "Conversation is in Spanish"];
        let few_shots = RAGPrompts::few_shot_examples();
        let custom = Some("Focus on emotional wellbeing indicators");
        
        let prompt = RAGPrompts::build_adaptive_prompt(
            RAGPrompts::base_system_prompt(),
            &context,
            &few_shots,
            custom,
        );
        
        assert!(prompt.contains("CONTEXT"));
        assert!(prompt.contains("FEW-SHOT EXAMPLES"));
        assert!(prompt.contains("CUSTOM INSTRUCTIONS"));
    }
    
    #[test]
    fn test_prompt_priority() {
        assert_eq!(PromptCategory::Grooming.get_priority(), 1);
        assert_eq!(PromptCategory::SelfHarm.get_priority(), 1);
        assert_eq!(PromptCategory::Bullying.get_priority(), 2);
        assert_eq!(PromptCategory::Safe.get_priority(), 4);
    }
    
    #[test]
    fn test_few_shot_examples() {
        let examples = RAGPrompts::few_shot_examples();
        assert_eq!(examples.len(), 5);
        
        let grooming_example = examples.iter().find(|e| e.category == "grooming");
        assert!(grooming_example.is_some());
        assert!(grooming_example.unwrap().input.contains("secreto"));
    }
}
