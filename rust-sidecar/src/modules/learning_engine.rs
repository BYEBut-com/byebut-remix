//! Learning Engine - Motor de Aprendizaje
//!
//! Este sistema aprende de los resultados de contenido generado,
//  optimiza predicciones futuras, y mejora el sistema continuamente.

use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;

/// Datos de aprendizaje
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningData {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub content_idea_id: Uuid,
    pub platform: String,
    pub target_audience: String,
    pub tone: String,
    pub topic: String,
    pub predicted_engagement: f64,
    pub predicted_conversion: f64,
    pub actual_engagement: f64,
    pub actual_conversion: f64,
    pub engagement_accuracy: f64,
    pub conversion_accuracy: f64,
    pub feedback_score: Option<f64>, // 1-5
    pub lessons_learned: Vec<String>,
}

/// Métrica de aprendizaje
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningMetric {
    pub metric_name: String,
    pub current_value: f64,
    pub previous_value: f64,
    pub improvement_pct: f64,
    pub trend: LearningTrend,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LearningTrend {
    Improving,
    Stable,
    Declining,
    Unknown,
}

/// Optimización sugerida
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizationSuggestion {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub suggestion_type: SuggestionType,
    pub description: String,
    pub expected_improvement_pct: f64,
    pub implementation_effort: ImplementationEffort,
    pub priority: Priority,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SuggestionType {
    ContentOptimization,
    PlatformAdjustment,
    ToneModification,
    AudienceShift,
    TimingChange,
    HashtagStrategy,
    MediaFormat,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ImplementationEffort {
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Priority {
    Low,
    Medium,
    High,
    Critical,
}

/// Learning Engine
pub struct LearningEngine {
    learning_data: Arc<RwLock<Vec<LearningData>>>,
    metrics: Arc<RwLock<HashMap<String, LearningMetric>>>,
    optimization_suggestions: Arc<RwLock<Vec<OptimizationSuggestion>>>,
    platform_performance: Arc<RwLock<HashMap<String, PlatformPerformance>>>,
    audience_performance: Arc<RwLock<HashMap<String, AudiencePerformance>>>,
}

/// Performance por plataforma
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformPerformance {
    pub platform: String,
    pub total_content: usize,
    pub avg_engagement: f64,
    pub avg_conversion: f64,
    pub best_performing_tone: String,
    pub best_posting_time: String,
    pub improvement_opportunities: Vec<String>,
}

/// Performance por audiencia
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudiencePerformance {
    pub audience: String,
    pub total_content: usize,
    pub avg_engagement: f64,
    pub avg_conversion: f64,
    pub best_platform: String,
    pub conversion_rate_trend: LearningTrend,
}

impl LearningEngine {
    pub fn new() -> Self {
        Self {
            learning_data: Arc::new(RwLock::new(Vec::new())),
            metrics: Arc::new(RwLock::new(HashMap::new())),
            optimization_suggestions: Arc::new(RwLock::new(Vec::new())),
            platform_performance: Arc::new(RwLock::new(HashMap::new())),
            audience_performance: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Registrar resultado de contenido
    pub fn register_content_result(
        &self,
        content_idea_id: Uuid,
        platform: String,
        target_audience: String,
        tone: String,
        topic: String,
        predicted_engagement: f64,
        predicted_conversion: f64,
        actual_engagement: f64,
        actual_conversion: f64,
        feedback_score: Option<f64>,
    ) -> Result<(), String> {
        let engagement_accuracy = if predicted_engagement > 0.0 {
            (1.0 - (predicted_engagement - actual_engagement).abs() / predicted_engagement) * 100.0
        } else {
            0.0
        };
        
        let conversion_accuracy = if predicted_conversion > 0.0 {
            (1.0 - (predicted_conversion - actual_conversion).abs() / predicted_conversion) * 100.0
        } else {
            0.0
        };
        
        let lessons_learned = self.generate_lessons_learned(
            &platform,
            &target_audience,
            &tone,
            engagement_accuracy,
            conversion_accuracy,
        );
        
        let data = LearningData {
            id: Uuid::new_v4(),
            timestamp: Utc::now(),
            content_idea_id,
            platform,
            target_audience,
            tone,
            topic,
            predicted_engagement,
            predicted_conversion,
            actual_engagement,
            actual_conversion,
            engagement_accuracy,
            conversion_accuracy,
            feedback_score,
            lessons_learned,
        };
        
        let mut learning_data = self.learning_data.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        learning_data.push(data);
        drop(learning_data);
        
        // Actualizar métricas
        self.update_metrics()?;
        
        // Actualizar performance por plataforma
        self.update_platform_performance()?;
        
        // Actualizar performance por audiencia
        self.update_audience_performance()?;
        
        // Generar optimizaciones
        self.generate_optimization_suggestions()?;
        
        Ok(())
    }

    /// Generar lecciones aprendidas
    fn generate_lessons_learned(
        &self,
        platform: &str,
        target_audience: &str,
        tone: &str,
        engagement_accuracy: f64,
        conversion_accuracy: f64,
    ) -> Vec<String> {
        let mut lessons = Vec::new();
        
        if engagement_accuracy < 70.0 {
            lessons.push(format!("Engagement prediction for {} needs improvement", platform));
        }
        
        if conversion_accuracy < 70.0 {
            lessons.push(format!("Conversion prediction for {} target audience needs adjustment", target_audience));
        }
        
        if engagement_accuracy > 85.0 && conversion_accuracy > 85.0 {
            lessons.push(format!("Tone '{}' works well for {} platform", tone, platform));
        }
        
        if engagement_accuracy < 50.0 {
            lessons.push(format!("Consider changing tone for {} platform", platform));
        }
        
        lessons
    }

    /// Actualizar métricas
    fn update_metrics(&self) -> Result<(), String> {
        let learning_data = self.learning_data.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        if learning_data.is_empty() {
            return Ok(());
        }
        
        let total_content = learning_data.len();
        let avg_engagement_accuracy: f64 = learning_data.iter()
            .map(|d| d.engagement_accuracy)
            .sum::<f64>() / total_content as f64;
        
        let avg_conversion_accuracy: f64 = learning_data.iter()
            .map(|d| d.conversion_accuracy)
            .sum::<f64>() / total_content as f64;
        
        let mut metrics = self.metrics.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        let previous_engagement = metrics.get("engagement_accuracy")
            .map(|m| m.current_value)
            .unwrap_or(0.0);
        
        let engagement_improvement = if previous_engagement > 0.0 {
            ((avg_engagement_accuracy - previous_engagement) / previous_engagement) * 100.0
        } else {
            0.0
        };
        
        metrics.insert("engagement_accuracy".to_string(), LearningMetric {
            metric_name: "engagement_accuracy".to_string(),
            current_value: avg_engagement_accuracy,
            previous_value: previous_engagement,
            improvement_pct: engagement_improvement,
            trend: if engagement_improvement > 5.0 {
                LearningTrend::Improving
            } else if engagement_improvement < -5.0 {
                LearningTrend::Declining
            } else {
                LearningTrend::Stable
            },
        });
        
        let previous_conversion = metrics.get("conversion_accuracy")
            .map(|m| m.current_value)
            .unwrap_or(0.0);
        
        let conversion_improvement = if previous_conversion > 0.0 {
            ((avg_conversion_accuracy - previous_conversion) / previous_conversion) * 100.0
        } else {
            0.0
        };
        
        metrics.insert("conversion_accuracy".to_string(), LearningMetric {
            metric_name: "conversion_accuracy".to_string(),
            current_value: avg_conversion_accuracy,
            previous_value: previous_conversion,
            improvement_pct: conversion_improvement,
            trend: if conversion_improvement > 5.0 {
                LearningTrend::Improving
            } else if conversion_improvement < -5.0 {
                LearningTrend::Declining
            } else {
                LearningTrend::Stable
            },
        });
        
        Ok(())
    }

    /// Actualizar performance por plataforma
    fn update_platform_performance(&self) -> Result<(), String> {
        let learning_data = self.learning_data.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        let mut platform_data: HashMap<String, Vec<&LearningData>> = HashMap::new();
        
        for data in learning_data.iter() {
            platform_data.entry(data.platform.clone())
                .or_insert_with(Vec::new)
                .push(data);
        }
        
        let mut platform_performance = self.platform_performance.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        for (platform, data_points) in platform_data.iter() {
            if data_points.is_empty() {
                continue;
            }
            
            let total_content = data_points.len();
            let avg_engagement: f64 = data_points.iter()
                .map(|d| d.actual_engagement)
                .sum::<f64>() / total_content as f64;
            
            let avg_conversion: f64 = data_points.iter()
                .map(|d| d.actual_conversion)
                .sum::<f64>() / total_content as f64;
            
            // Find best performing tone
            let mut tone_performance: HashMap<String, Vec<f64>> = HashMap::new();
            for data in data_points.iter() {
                tone_performance.entry(data.tone.clone())
                    .or_insert_with(Vec::new)
                    .push(data.actual_engagement);
            }
            
            let best_performing_tone = tone_performance.iter()
                .max_by_key(|(_, scores)| {
                    let avg: f64 = scores.iter().sum::<f64>() / scores.len() as f64;
                    (avg * 100.0) as u64
                })
                .map(|(tone, _)| tone.clone())
                .unwrap_or("Unknown".to_string());
            
            let improvement_opportunities = if avg_engagement < 50.0 {
                vec![
                    "Consider changing content strategy".to_string(),
                    "Review posting times".to_string(),
                ]
            } else if avg_conversion < 30.0 {
                vec![
                    "Improve call-to-action".to_string(),
                    "Target audience refinement".to_string(),
                ]
            } else {
                vec![]
            };
            
            platform_performance.insert(platform.clone(), PlatformPerformance {
                platform: platform.clone(),
                total_content,
                avg_engagement,
                avg_conversion,
                best_performing_tone,
                best_posting_time: "09:00".to_string(), // Default, would be calculated from real data
                improvement_opportunities,
            });
        }
        
        Ok(())
    }

    /// Actualizar performance por audiencia
    fn update_audience_performance(&self) -> Result<(), String> {
        let learning_data = self.learning_data.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        let mut audience_data: HashMap<String, Vec<&LearningData>> = HashMap::new();
        
        for data in learning_data.iter() {
            audience_data.entry(data.target_audience.clone())
                .or_insert_with(Vec::new)
                .push(data);
        }
        
        let mut audience_performance = self.audience_performance.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        for (audience, data_points) in audience_data.iter() {
            if data_points.is_empty() {
                continue;
            }
            
            let total_content = data_points.len();
            let avg_engagement: f64 = data_points.iter()
                .map(|d| d.actual_engagement)
                .sum::<f64>() / total_content as f64;
            
            let avg_conversion: f64 = data_points.iter()
                .map(|d| d.actual_conversion)
                .sum::<f64>() / total_content as f64;
            
            // Find best platform
            let mut platform_performance: HashMap<String, Vec<f64>> = HashMap::new();
            for data in data_points.iter() {
                platform_performance.entry(data.platform.clone())
                    .or_insert_with(Vec::new)
                    .push(data.actual_conversion);
            }
            
            let best_platform = platform_performance.iter()
                .max_by_key(|(_, scores)| {
                    let avg: f64 = scores.iter().sum::<f64>() / scores.len() as f64;
                    (avg * 100.0) as u64
                })
                .map(|(platform, _)| platform.clone())
                .unwrap_or("Unknown".to_string());
            
            audience_performance.insert(audience.clone(), AudiencePerformance {
                audience: audience.clone(),
                total_content,
                avg_engagement,
                avg_conversion,
                best_platform,
                conversion_rate_trend: LearningTrend::Unknown, // Would be calculated from historical data
            });
        }
        
        Ok(())
    }

    /// Generar sugerencias de optimización
    fn generate_optimization_suggestions(&self) -> Result<(), String> {
        let platform_performance = self.platform_performance.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        let mut suggestions = Vec::new();
        
        for (platform, performance) in platform_performance.iter() {
            if performance.avg_engagement < 50.0 {
                suggestions.push(OptimizationSuggestion {
                    id: Uuid::new_v4(),
                    timestamp: Utc::now(),
                    suggestion_type: SuggestionType::PlatformAdjustment,
                    description: format!("Improve content strategy for {} - current engagement is {:.1}%", platform, performance.avg_engagement),
                    expected_improvement_pct: 25.0,
                    implementation_effort: ImplementationEffort::Medium,
                    priority: Priority::High,
                });
            }
            
            if performance.avg_conversion < 30.0 {
                suggestions.push(OptimizationSuggestion {
                    id: Uuid::new_v4(),
                    timestamp: Utc::now(),
                    suggestion_type: SuggestionType::ContentOptimization,
                    description: format!("Optimize call-to-action for {} - current conversion is {:.1}%", platform, performance.avg_conversion),
                    expected_improvement_pct: 35.0,
                    implementation_effort: ImplementationEffort::Low,
                    priority: Priority::High,
                });
            }
            
            if !performance.improvement_opportunities.is_empty() {
                for opportunity in &performance.improvement_opportunities {
                    suggestions.push(OptimizationSuggestion {
                        id: Uuid::new_v4(),
                        timestamp: Utc::now(),
                        suggestion_type: SuggestionType::TimingChange,
                        description: format!("{} for {}", opportunity, platform),
                        expected_improvement_pct: 15.0,
                        implementation_effort: ImplementationEffort::Low,
                        priority: Priority::Medium,
                    });
                }
            }
        }
        
        let mut optimization_suggestions = self.optimization_suggestions.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        optimization_suggestions.extend(suggestions);
        
        Ok(())
    }

    /// Obtener métricas de aprendizaje
    pub fn get_learning_metrics(&self) -> Result<HashMap<String, LearningMetric>, String> {
        let metrics = self.metrics.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(metrics.clone())
    }

    /// Obtener performance por plataforma
    pub fn get_platform_performance(&self) -> Result<HashMap<String, PlatformPerformance>, String> {
        let performance = self.platform_performance.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(performance.clone())
    }

    /// Obtener performance por audiencia
    pub fn get_audience_performance(&self) -> Result<HashMap<String, AudiencePerformance>, String> {
        let performance = self.audience_performance.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(performance.clone())
    }

    /// Obtener sugerencias de optimización
    pub fn get_optimization_suggestions(&self) -> Result<Vec<OptimizationSuggestion>, String> {
        let suggestions = self.optimization_suggestions.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(suggestions.clone())
    }

    /// Obtener datos de aprendizaje
    pub fn get_learning_data(&self) -> Result<Vec<LearningData>, String> {
        let data = self.learning_data.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(data.clone())
    }
}

impl Default for LearningEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_register_content_result() {
        let engine = LearningEngine::new();
        
        let result = engine.register_content_result(
            Uuid::new_v4(),
            "LinkedIn".to_string(),
            "Enterprises".to_string(),
            "Professional".to_string(),
            "Digital Wellbeing".to_string(),
            70.0,
            30.0,
            65.0,
            28.0,
            Some(4.0),
        );
        
        assert!(result.is_ok());
    }

    #[test]
    fn test_get_learning_metrics() {
        let engine = LearningEngine::new();
        
        // Register some data first
        engine.register_content_result(
            Uuid::new_v4(),
            "LinkedIn".to_string(),
            "Enterprises".to_string(),
            "Professional".to_string(),
            "Digital Wellbeing".to_string(),
            70.0,
            30.0,
            65.0,
            28.0,
            Some(4.0),
        ).unwrap();
        
        let metrics = engine.get_learning_metrics().unwrap();
        
        assert!(metrics.contains_key("engagement_accuracy"));
        assert!(metrics.contains_key("conversion_accuracy"));
    }

    #[test]
    fn test_get_platform_performance() {
        let engine = LearningEngine::new();
        
        // Register some data first
        engine.register_content_result(
            Uuid::new_v4(),
            "LinkedIn".to_string(),
            "Enterprises".to_string(),
            "Professional".to_string(),
            "Digital Wellbeing".to_string(),
            70.0,
            30.0,
            65.0,
            28.0,
            Some(4.0),
        ).unwrap();
        
        let performance = engine.get_platform_performance().unwrap();
        
        assert!(performance.contains_key("LinkedIn"));
    }
}