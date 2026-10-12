//! Self-Reflection and Auto-Correction System
//!
//! This module provides:
//! - Real-time self-reflection capabilities
//! - Automatic error detection and correction
//! - Confidence calibration
//! - Learning from mistakes
//! - Quality assurance loops
//! - Adaptive behavior modification

use crate::error::Result;
use crate::llm_integration::AdvancedLLMClient;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Reflection event
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReflectionEvent {
    pub event_id: String,
    pub timestamp: String,
    pub trigger: ReflectionTrigger,
    pub original_action: String,
    pub reflection_result: ReflectionResult,
    pub correction_applied: Option<String>,
    pub confidence_before: f32,
    pub confidence_after: f32,
}

/// What triggered the reflection
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ReflectionTrigger {
    LowConfidence,
    ErrorDetected,
    UserFeedback,
    PeriodicReview,
    Inconsistency,
    ExternalValidation,
}

/// Result of reflection
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReflectionResult {
    pub needs_correction: bool,
    pub correction_type: Option<CorrectionType>,
    pub reasoning: String,
    pub suggested_improvement: Option<String>,
    pub severity: Severity,
}

/// Type of correction needed
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CorrectionType {
    Retry,
    AlternativeApproach,
    ParameterAdjustment,
    CompleteRedo,
    MinorTweak,
    HumanIntervention,
}

/// Severity of issue
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum Severity {
    Low,
    Medium,
    High,
    Critical,
}

/// Self-reflection configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReflectionConfig {
    pub confidence_threshold: f32,
    pub reflection_frequency_ms: u64,
    pub max_reflection_history: usize,
    pub auto_correction_enabled: bool,
    pub learning_rate: f32,
    pub error_tolerance: f32,
}

impl Default for ReflectionConfig {
    fn default() -> Self {
        Self {
            confidence_threshold: 0.7,
            reflection_frequency_ms: 5000,
            max_reflection_history: 100,
            auto_correction_enabled: true,
            learning_rate: 0.1,
            error_tolerance: 0.2,
        }
    }
}

/// Performance metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceMetrics {
    pub total_actions: u64,
    pub successful_actions: u64,
    pub corrected_actions: u64,
    pub average_confidence: f32,
    pub average_quality: f32,
    pub learning_progress: f32,
}

/// Self-reflection engine
pub struct SelfReflectionEngine {
    config: ReflectionConfig,
    llm_client: Arc<AdvancedLLMClient>,
    reflection_history: Arc<RwLock<VecDeque<ReflectionEvent>>>,
    performance_metrics: Arc<RwLock<PerformanceMetrics>>,
    confidence_model: Arc<RwLock<ConfidenceModel>>,
}

/// Confidence model for calibration
#[derive(Debug, Clone, Serialize, Deserialize)]
struct ConfidenceModel {
    calibration_factor: f32,
    recent_confidences: Vec<f32>,
    recent_accuracies: Vec<bool>,
}

impl SelfReflectionEngine {
    pub fn new(config: ReflectionConfig, llm_client: Arc<AdvancedLLMClient>) -> Self {
        Self {
            config,
            llm_client,
            reflection_history: Arc::new(RwLock::new(VecDeque::with_capacity(100))),
            performance_metrics: Arc::new(RwLock::new(PerformanceMetrics {
                total_actions: 0,
                successful_actions: 0,
                corrected_actions: 0,
                average_confidence: 0.0,
                average_quality: 0.0,
                learning_progress: 0.0,
            })),
            confidence_model: Arc::new(RwLock::new(ConfidenceModel {
                calibration_factor: 1.0,
                recent_confidences: Vec::new(),
                recent_accuracies: Vec::new(),
            })),
        }
    }

    /// Reflect on an action before execution
    pub async fn reflect_before_action(
        &self,
        action: &str,
        confidence: f32,
    ) -> Result<ReflectionResult> {
        if confidence < self.config.confidence_threshold {
            return self
                .perform_reflection(action, ReflectionTrigger::LowConfidence, confidence)
                .await;
        }
        Ok(ReflectionResult {
            needs_correction: false,
            correction_type: None,
            reasoning: "Confidence above threshold, proceeding with action".to_string(),
            suggested_improvement: None,
            severity: Severity::Low,
        })
    }

    /// Reflect on an action after execution
    pub async fn reflect_after_action(
        &self,
        action: &str,
        result: &str,
        success: bool,
        confidence: f32,
    ) -> Result<ReflectionEvent> {
        let trigger = if success {
            ReflectionTrigger::PeriodicReview
        } else {
            ReflectionTrigger::ErrorDetected
        };

        let reflection_result = self
            .perform_reflection_with_result(action, result, trigger.clone(), confidence)
            .await?;

        let confidence_after = if reflection_result.needs_correction {
            confidence * 0.8 // Reduce confidence if correction needed
        } else {
            confidence * 1.1 // Boost confidence if all good
        }
        .min(1.0);

        let event = ReflectionEvent {
            event_id: format!("reflection-{}", uuid::Uuid::new_v4()),
            timestamp: chrono::Utc::now().to_rfc3339(),
            trigger,
            original_action: action.to_string(),
            reflection_result: reflection_result.clone(),
            correction_applied: if reflection_result.needs_correction
                && self.config.auto_correction_enabled
            {
                Some(self.apply_correction(action, &reflection_result).await?)
            } else {
                None
            },
            confidence_before: confidence,
            confidence_after,
        };

        // Update history
        {
            let mut history = self.reflection_history.write().await;
            history.push_back(event.clone());
            if history.len() > self.config.max_reflection_history {
                history.pop_front();
            }
        }

        // Update metrics
        self.update_metrics(success, confidence, confidence_after)
            .await;

        // Update confidence model
        self.update_confidence_model(confidence, success).await;

        Ok(event)
    }

    /// Perform reflection on an action
    async fn perform_reflection(
        &self,
        action: &str,
        trigger: ReflectionTrigger,
        confidence: f32,
    ) -> Result<ReflectionResult> {
        let system_prompt = "You are a self-reflection AI. Analyze the proposed action for potential issues, risks, or improvements. Be critical but constructive.";
        let user_prompt = format!(
            "Action: {}\nConfidence: {:.2}\nTrigger: {:?}\n\nAnalyze this action and determine if it needs correction. Provide reasoning and severity.",
            action, confidence, trigger
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.3,
            max_tokens: 1024,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;

        self.parse_reflection_result(&result.content)
    }

    /// Perform reflection with actual result
    async fn perform_reflection_with_result(
        &self,
        action: &str,
        result: &str,
        trigger: ReflectionTrigger,
        confidence: f32,
    ) -> Result<ReflectionResult> {
        let system_prompt = "You are a self-reflection AI. Analyze the action and its result. Determine if the action was successful and if improvements are needed.";
        let user_prompt = format!(
            "Action: {}\nResult: {}\nTrigger: {:?}\nConfidence: {:.2}\n\nAnalyze and determine if correction is needed.",
            action, result, trigger, confidence
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.3,
            max_tokens: 1024,
            ..Default::default()
        };

        let llm_result = self.llm_client.generate(messages, params, None).await?;

        self.parse_reflection_result(&llm_result.content)
    }

    /// Parse reflection result from LLM response
    fn parse_reflection_result(&self, content: &str) -> Result<ReflectionResult> {
        let content_lower = content.to_lowercase();

        let needs_correction = content_lower.contains("correction")
            || content_lower.contains("improvement")
            || content_lower.contains("error")
            || content_lower.contains("issue");

        let correction_type = if needs_correction {
            if content_lower.contains("retry") {
                Some(CorrectionType::Retry)
            } else if content_lower.contains("alternative") {
                Some(CorrectionType::AlternativeApproach)
            } else if content_lower.contains("parameter") {
                Some(CorrectionType::ParameterAdjustment)
            } else if content_lower.contains("redo") {
                Some(CorrectionType::CompleteRedo)
            } else if content_lower.contains("minor") {
                Some(CorrectionType::MinorTweak)
            } else {
                Some(CorrectionType::HumanIntervention)
            }
        } else {
            None
        };

        let severity = if content_lower.contains("critical") {
            Severity::Critical
        } else if content_lower.contains("high") || content_lower.contains("major") {
            Severity::High
        } else if content_lower.contains("medium") || content_lower.contains("moderate") {
            Severity::Medium
        } else {
            Severity::Low
        };

        let suggested_improvement = if needs_correction {
            Some(
                content
                    .lines()
                    .filter(|line| {
                        line.to_lowercase().contains("suggest")
                            || line.to_lowercase().contains("recommend")
                            || line.to_lowercase().contains("should")
                    })
                    .map(|line| line.trim().to_string())
                    .collect::<Vec<_>>()
                    .join("\n"),
            )
        } else {
            None
        };

        Ok(ReflectionResult {
            needs_correction,
            correction_type,
            reasoning: content.to_string(),
            suggested_improvement,
            severity,
        })
    }

    /// Apply correction to an action
    async fn apply_correction(
        &self,
        action: &str,
        reflection: &ReflectionResult,
    ) -> Result<String> {
        let system_prompt = "You are a correction AI. Based on the reflection analysis, provide a corrected version of the action.";
        let user_prompt = format!(
            "Original action: {}\nReflection: {}\nSeverity: {:?}\n\nProvide the corrected action:",
            action, reflection.reasoning, reflection.severity
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.2, // Lower temperature for consistent corrections
            max_tokens: 1024,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;
        Ok(result.content)
    }

    /// Update performance metrics
    async fn update_metrics(&self, success: bool, confidence_before: f32, confidence_after: f32) {
        let mut metrics = self.performance_metrics.write().await;

        metrics.total_actions += 1;
        if success {
            metrics.successful_actions += 1;
        }

        // Update average confidence
        let total_confidence =
            metrics.average_confidence * (metrics.total_actions - 1) as f32 + confidence_before;
        metrics.average_confidence = total_confidence / metrics.total_actions as f32;

        // Update learning progress based on confidence improvement
        if confidence_after > confidence_before {
            metrics.learning_progress +=
                self.config.learning_rate * (confidence_after - confidence_before);
        }
    }

    /// Update confidence model based on feedback
    async fn update_confidence_model(&self, confidence: f32, was_accurate: bool) {
        let mut model = self.confidence_model.write().await;

        model.recent_confidences.push(confidence);
        model.recent_accuracies.push(was_accurate);

        // Keep only recent history
        if model.recent_confidences.len() > 50 {
            model.recent_confidences.remove(0);
            model.recent_accuracies.remove(0);
        }

        // Recalibrate based on recent performance
        if model.recent_confidences.len() >= 10 {
            let avg_confidence: f32 = model.recent_confidences.iter().sum::<f32>()
                / model.recent_confidences.len() as f32;
            let accuracy_rate: f32 = model
                .recent_accuracies
                .iter()
                .map(|&x| if x { 1.0 } else { 0.0 })
                .sum::<f32>()
                / model.recent_accuracies.len() as f32;

            // Adjust calibration factor
            if accuracy_rate > avg_confidence {
                model.calibration_factor *= 1.05; // Underconfident, boost
            } else if accuracy_rate < avg_confidence {
                model.calibration_factor *= 0.95; // Overconfident, reduce
            }
        }
    }

    /// Get calibrated confidence
    pub async fn get_calibrated_confidence(&self, raw_confidence: f32) -> f32 {
        let model = self.confidence_model.read().await;
        (raw_confidence * model.calibration_factor).min(1.0)
    }

    /// Get reflection history
    pub async fn get_reflection_history(&self, limit: usize) -> Vec<ReflectionEvent> {
        let history = self.reflection_history.read().await;
        history.iter().rev().take(limit).cloned().collect()
    }

    /// Get performance metrics
    pub async fn get_performance_metrics(&self) -> PerformanceMetrics {
        self.performance_metrics.read().await.clone()
    }

    /// Get learning insights
    pub async fn get_learning_insights(&self) -> LearningInsights {
        let history = self.reflection_history.read().await;
        let metrics = self.performance_metrics.read().await;

        let corrections_by_type: HashMap<String, usize> = history
            .iter()
            .filter_map(|event| event.reflection_result.correction_type.as_ref())
            .map(|correction_type| (format!("{:?}", correction_type), 1))
            .fold(HashMap::new(), |mut acc, (type_name, count)| {
                *acc.entry(type_name).or_insert(0) += count;
                acc
            });

        let common_issues: Vec<String> = history
            .iter()
            .filter(|event| event.reflection_result.needs_correction)
            .map(|event| event.reflection_result.reasoning.clone())
            .collect();

        let improvement_rate = if metrics.total_actions > 0 {
            metrics.corrected_actions as f32 / metrics.total_actions as f32
        } else {
            0.0
        };

        LearningInsights {
            total_reflections: history.len(),
            corrections_applied: metrics.corrected_actions,
            corrections_by_type,
            common_issues,
            improvement_rate,
            learning_progress: metrics.learning_progress,
            calibration_factor: self.confidence_model.read().await.calibration_factor,
        }
    }

    /// Periodic self-assessment
    pub async fn periodic_self_assessment(&self) -> Result<SelfAssessment> {
        let metrics = self.get_performance_metrics().await;
        let insights = self.get_learning_insights().await;

        let system_prompt = "You are a self-assessment AI. Analyze the performance metrics and learning insights to provide a comprehensive self-assessment.";
        let user_prompt = format!(
            "Metrics: {:?}\nInsights: {:?}\n\nProvide a self-assessment including strengths, weaknesses, and recommendations for improvement.",
            metrics, insights
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.5,
            max_tokens: 2048,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;
        let content = result.content.clone();

        Ok(SelfAssessment {
            assessment: content.clone(),
            overall_score: metrics.average_confidence * metrics.average_quality,
            strengths: self.extract_strengths(&content),
            weaknesses: self.extract_weaknesses(&content),
            recommendations: self.extract_recommendations(&content),
            timestamp: chrono::Utc::now().to_rfc3339(),
        })
    }

    /// Extract strengths from assessment
    fn extract_strengths(&self, content: &str) -> Vec<String> {
        content
            .lines()
            .filter(|line| {
                line.to_lowercase().contains("strength")
                    || line.to_lowercase().contains("good")
                    || line.to_lowercase().contains("effective")
            })
            .map(|line| line.trim().to_string())
            .collect()
    }

    /// Extract weaknesses from assessment
    fn extract_weaknesses(&self, content: &str) -> Vec<String> {
        content
            .lines()
            .filter(|line| {
                line.to_lowercase().contains("weakness")
                    || line.to_lowercase().contains("improve")
                    || line.to_lowercase().contains("issue")
            })
            .map(|line| line.trim().to_string())
            .collect()
    }

    /// Extract recommendations from assessment
    fn extract_recommendations(&self, content: &str) -> Vec<String> {
        content
            .lines()
            .filter(|line| {
                line.to_lowercase().contains("recommend")
                    || line.to_lowercase().contains("suggest")
                    || line.to_lowercase().contains("should")
            })
            .map(|line| line.trim().to_string())
            .collect()
    }
}

/// Learning insights
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningInsights {
    pub total_reflections: usize,
    pub corrections_applied: u64,
    pub corrections_by_type: HashMap<String, usize>,
    pub common_issues: Vec<String>,
    pub improvement_rate: f32,
    pub learning_progress: f32,
    pub calibration_factor: f32,
}

/// Self-assessment result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelfAssessment {
    pub assessment: String,
    pub overall_score: f32,
    pub strengths: Vec<String>,
    pub weaknesses: Vec<String>,
    pub recommendations: Vec<String>,
    pub timestamp: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_reflection_config_default() {
        let config = ReflectionConfig::default();
        assert_eq!(config.confidence_threshold, 0.7);
        assert!(config.auto_correction_enabled);
    }

    #[test]
    fn test_parse_reflection_result() {
        let engine = SelfReflectionEngine::new(
            ReflectionConfig::default(),
            Arc::new(AdvancedLLMClient::new(
                crate::llm_integration::LLMConfig::default(),
            )),
        );

        let content = "This action needs correction. There is a critical issue.";
        let result = engine.parse_reflection_result(content).unwrap();

        assert!(result.needs_correction);
        assert_eq!(result.severity, Severity::Critical);
    }
}
