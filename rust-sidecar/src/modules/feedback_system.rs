//! Feedback System - Sistema de feedback loop para mejora continua
//!
//! Este módulo implementa el sistema para que usuarios reporten:
//! - Falsos positivos (contenido marcado como peligroso pero que no lo es)
//! - Falsos negativos (contenido peligroso que no fue detectado)
//! - Validación de patrones detectados
//! - Sistema de aprendizaje con correcciones de usuarios
//!
//! El feedback se usa para mejorar continuamente la precisión del sistema.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{info, warn};

use super::lexicon_updater::LexiconUpdater;

/// Configuración del Feedback System
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedbackConfig {
    pub feedback_enabled: bool,
    pub auto_validate_threshold: usize, // Mínimo de reports para auto-validar
    pub auto_remove_threshold: usize,   // Mínimo de reports para auto-remover
    pub feedback_retention_days: u64,
    pub user_weight: f32, // Peso dado a feedback de usuarios vs análisis LLM
}

/// Reporte de feedback de usuario
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedbackReport {
    pub id: String,
    pub user_id: String,
    pub device_id: String,
    pub content: String,
    pub detected_threat: Option<String>,
    pub feedback_type: FeedbackType,
    pub confidence: f32,
    pub explanation: String,
    pub reported_at: DateTime<Utc>,
    pub is_processed: bool,
    pub action_taken: Option<String>,
}

/// Tipo de feedback
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum FeedbackType {
    FalsePositive, // Marcado como peligroso pero no lo es
    FalseNegative, // Peligroso pero no fue detectado
    Validation,    // Confirmación de detección correcta
    Improvement,   // Sugerencia de mejora
}

/// Estadística de feedback
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedbackStats {
    pub total_reports: u64,
    pub false_positives: u64,
    pub false_negatives: u64,
    pub validations: u64,
    pub overall_accuracy: f32,
    pub pattern_accuracy: HashMap<String, f32>,
    pub last_updated: DateTime<Utc>,
}

/// Feedback System principal
pub struct FeedbackSystem {
    config: FeedbackConfig,
    feedback_reports: Arc<RwLock<Vec<FeedbackReport>>>,
    feedback_stats: Arc<RwLock<FeedbackStats>>,
    lexicon_updater: Arc<LexiconUpdater>,
}

impl FeedbackSystem {
    /// Crear nuevo Feedback System
    pub fn new(config: FeedbackConfig, lexicon_updater: Arc<LexiconUpdater>) -> Self {
        let initial_stats = FeedbackStats {
            total_reports: 0,
            false_positives: 0,
            false_negatives: 0,
            validations: 0,
            overall_accuracy: 1.0,
            pattern_accuracy: HashMap::new(),
            last_updated: Utc::now(),
        };

        Self {
            config,
            feedback_reports: Arc::new(RwLock::new(Vec::new())),
            feedback_stats: Arc::new(RwLock::new(initial_stats)),
            lexicon_updater,
        }
    }

    /// Recibir reporte de feedback
    pub async fn submit_feedback(
        &self,
        report: FeedbackReport,
    ) -> Result<(), Box<dyn std::error::Error>> {
        if !self.config.feedback_enabled {
            return Err("Feedback system disabled".into());
        }

        info!(
            "[FeedbackSystem] Recibiendo feedback de usuario {}: {:?}",
            report.user_id, report.feedback_type
        );

        // Almacenar reporte
        let mut reports = self.feedback_reports.write().await;
        reports.push(report.clone());

        // Procesar feedback automáticamente si hay suficientes reports
        self.process_feedback_batch().await?;

        Ok(())
    }

    /// Procesar lote de feedbacks para aprendizaje automático
    async fn process_feedback_batch(&self) -> Result<(), Box<dyn std::error::Error>> {
        let mut reports = self.feedback_reports.write().await;
        let unprocessed: Vec<_> = reports
            .iter()
            .filter(|r| !r.is_processed)
            .cloned()
            .collect();

        if unprocessed.is_empty() {
            return Ok(());
        }

        info!(
            "[FeedbackSystem] Procesando {} reportes no procesados",
            unprocessed.len()
        );

        let mut stats = self.feedback_stats.write().await;
        let mut pattern_accuracy = stats.pattern_accuracy.clone();

        for report in &unprocessed {
            stats.total_reports += 1;

            match report.feedback_type {
                FeedbackType::FalsePositive => {
                    stats.false_positives += 1;

                    // Disminuir confianza del patrón si se reportó muchas veces
                    if let Some(detected_threat) = &report.detected_threat {
                        let current_accuracy = pattern_accuracy
                            .get(detected_threat)
                            .copied()
                            .unwrap_or(1.0);
                        let new_accuracy = (current_accuracy * 0.9).max(0.1); // Reducir 10%
                        pattern_accuracy.insert(detected_threat.clone(), new_accuracy);

                        info!("[FeedbackSystem] Patrón {} marcado como falso positivo (accuracy: {} -> {})", 
                              detected_threat, current_accuracy, new_accuracy);

                        // Si accuracy baja demasiado, considerar remover patrón
                        if new_accuracy < 0.3
                            && self.get_pattern_report_count(detected_threat).await
                                >= self.config.auto_remove_threshold
                        {
                            warn!(
                                "[FeedbackSystem] Patrón {} marcado para remoción (accuracy: {})",
                                detected_threat, new_accuracy
                            );
                            // Aquí se podría llamar al LexiconUpdater para remover el patrón
                        }
                    }
                }
                FeedbackType::FalseNegative => {
                    stats.false_negatives += 1;

                    // Agregar patrón a lexicon si el contenido es realmente peligroso
                    if report.confidence > 0.7 {
                        // Determinar categoría basado en el contenido
                        let category = self.determine_threat_category(&report.content).await;
                        self.lexicon_updater
                            .add_manual_pattern(category.clone(), report.content.clone())
                            .await?;

                        info!(
                            "[FeedbackSystem] Nuevo patrón agregado desde falso negativo: {}",
                            category
                        );
                    }
                }
                FeedbackType::Validation => {
                    stats.validations += 1;

                    // Aumentar confianza del patrón validado
                    if let Some(detected_threat) = &report.detected_threat {
                        let current_accuracy = pattern_accuracy
                            .get(detected_threat)
                            .copied()
                            .unwrap_or(0.5);
                        let new_accuracy = (current_accuracy * 1.1).min(1.0); // Aumentar 10%
                        pattern_accuracy.insert(detected_threat.clone(), new_accuracy);

                        info!(
                            "[FeedbackSystem] Patrón {} validado (accuracy: {} -> {})",
                            detected_threat, current_accuracy, new_accuracy
                        );
                    }
                }
                FeedbackType::Improvement => {
                    // Sugerencias de mejora - loggear para análisis manual
                    info!(
                        "[FeedbackSystem] Sugerencia de mejora: {}",
                        report.explanation
                    );
                }
            }

            // Marcar como procesado
            if let Some(r) = reports.iter_mut().find(|r| r.id == report.id) {
                r.is_processed = true;
                r.action_taken = Some("processed".to_string());
            }
        }

        // Calcular accuracy general
        if stats.total_reports > 0 {
            let correct_predictions =
                stats.total_reports - stats.false_positives - stats.false_negatives;
            stats.overall_accuracy = correct_predictions as f32 / stats.total_reports as f32;
        }

        stats.pattern_accuracy = pattern_accuracy;
        stats.last_updated = Utc::now();

        info!(
            "[FeedbackSystem] Estadísticas actualizadas: accuracy={}, total={}, FP={}, FN={}",
            stats.overall_accuracy,
            stats.total_reports,
            stats.false_positives,
            stats.false_negatives
        );

        Ok(())
    }

    /// Determinar categoría de amenaza basado en contenido
    async fn determine_threat_category(&self, content: &str) -> String {
        let content_lower = content.to_lowercase();

        // Análisis simple basado en palabras clave
        if content_lower.contains("no le cuentes")
            || content_lower.contains("borra los mensajes")
            || content_lower.contains("nuestro secreto")
        {
            "grooming".to_string()
        } else if content_lower.contains("gordo")
            || content_lower.contains("inutil")
            || content_lower.contains("nadie te quiere")
        {
            "cyberbullying".to_string()
        } else {
            "other".to_string()
        }
    }

    /// Obtener cantidad de reports para un patrón específico
    async fn get_pattern_report_count(&self, pattern: &str) -> usize {
        let reports = self.feedback_reports.read().await;
        reports
            .iter()
            .filter(|r| {
                r.detected_threat
                    .as_ref()
                    .map(|t| t.contains(pattern))
                    .unwrap_or(false)
            })
            .filter(|r| r.feedback_type == FeedbackType::FalsePositive)
            .count()
    }

    /// Obtener estadísticas de feedback
    pub async fn get_feedback_stats(&self) -> FeedbackStats {
        self.feedback_stats.read().await.clone()
    }

    /// Obtener reportes de feedback
    pub async fn get_feedback_reports(&self) -> Vec<FeedbackReport> {
        self.feedback_reports.read().await.clone()
    }

    /// Obtener reportes de feedback por usuario
    pub async fn get_user_feedback(&self, user_id: &str) -> Vec<FeedbackReport> {
        let reports = self.feedback_reports.read().await;
        reports
            .iter()
            .filter(|r| r.user_id == user_id)
            .cloned()
            .collect()
    }

    /// Actualizar configuración
    pub fn update_config(&mut self, config: FeedbackConfig) {
        self.config = config;
        info!("[FeedbackSystem] Configuración actualizada");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_feedback_config_default() {
        let config = FeedbackConfig {
            feedback_enabled: true,
            auto_validate_threshold: 10,
            auto_remove_threshold: 5,
            feedback_retention_days: 30,
            user_weight: 0.7,
        };

        assert!(config.feedback_enabled);
        assert_eq!(config.auto_validate_threshold, 10);
    }

    #[test]
    fn test_feedback_report_creation() {
        let report = FeedbackReport {
            id: uuid::Uuid::new_v4().to_string(),
            user_id: "user123".to_string(),
            device_id: "device456".to_string(),
            content: "Este contenido no es peligroso".to_string(),
            detected_threat: Some("grooming".to_string()),
            feedback_type: FeedbackType::FalsePositive,
            confidence: 0.9,
            explanation: "Es una conversación normal".to_string(),
            reported_at: Utc::now(),
            is_processed: false,
            action_taken: None,
        };

        assert_eq!(report.feedback_type, FeedbackType::FalsePositive);
        assert!(!report.is_processed);
    }
}
