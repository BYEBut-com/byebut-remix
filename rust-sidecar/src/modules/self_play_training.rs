//! Self-Play Training Mode - Aprendizaje Proactivo Continuo
//!
//! Este módulo implementa un sistema de "self-play" similar a AlphaGo Zero:
//! - Genera tareas sintéticas aleatorias en background
//! - Ejecuta predicciones sobre esas tareas
//! - Compara con resultados reales o simulados
//! - Ajusta modelos estadísticos continuamente
//! - Todo sin intervención humana
//!
//! Aplicado por ByeBut Autonomous Agent - 2026-10-19

use rand::Rng;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::Mutex;
use tokio::time::interval;

use crate::modules::meta_learning_engine::LearningEngine;
use crate::modules::performance_metrics::ExecutionMetrics;
use crate::modules::timing_predictor::TimingPredictor;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelfPlayConfig {
    /// Intervalo entre sesiones de self-play (ms)
    pub training_interval_ms: u64,
    /// Cantidad de tareas sintéticas por sesión
    pub tasks_per_session: usize,
    /// Habilitar/deshabilitar self-play
    pub enabled: bool,
    /// Variación aleatoria de tiempos (±%)
    pub timing_variance_percent: f64,
}

impl Default for SelfPlayConfig {
    fn default() -> Self {
        // Habilitar Self-Play por defecto para máxima excelencia
        let enabled = std::env::var("ENABLE_SELF_PLAY_TRAINING")
            .map(|v| v.to_lowercase() == "true")
            .unwrap_or(true); // Default: true - activado para aprendizaje continuo

        SelfPlayConfig {
            training_interval_ms: 60000, // 1 minuto
            tasks_per_session: 10,
            enabled,
            timing_variance_percent: 20.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyntheticTask {
    pub task_id: String,
    pub task_type: String,
    pub predicted_duration_ms: u64,
    pub actual_duration_ms: u64,
    pub steps: Vec<TaskStep>,
    pub created_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskStep {
    pub step_name: String,
    pub predicted_duration_ms: u64,
    pub actual_duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelfPlayStats {
    pub total_sessions: u64,
    pub total_tasks_generated: u64,
    pub average_prediction_error_ms: f64,
    pub average_accuracy_percent: f64,
    pub last_session_at: u64,
    pub is_running: bool,
}

// ============================================================================
// SELF-PLAY TRAINING ENGINE
// ============================================================================

pub struct SelfPlayTrainingEngine {
    config: Arc<Mutex<SelfPlayConfig>>,
    learning_engine: Arc<LearningEngine>,
    timing_predictor: Arc<TimingPredictor>,
    stats: Arc<Mutex<SelfPlayStats>>,
    is_running: Arc<Mutex<bool>>,
}

impl SelfPlayTrainingEngine {
    pub fn new(
        learning_engine: Arc<LearningEngine>,
        timing_predictor: Arc<TimingPredictor>,
    ) -> Self {
        SelfPlayTrainingEngine {
            config: Arc::new(Mutex::new(SelfPlayConfig::default())),
            learning_engine,
            timing_predictor,
            stats: Arc::new(Mutex::new(SelfPlayStats {
                total_sessions: 0,
                total_tasks_generated: 0,
                average_prediction_error_ms: 0.0,
                average_accuracy_percent: 0.0,
                last_session_at: 0,
                is_running: false,
            })),
            is_running: Arc::new(Mutex::new(false)),
        }
    }

    /// Iniciar el ciclo de self-play en background
    pub async fn start(&self) {
        let mut is_running = self.is_running.lock().await;
        if *is_running {
            tracing::warn!("[SelfPlay] Ya está corriendo");
            return;
        }
        *is_running = true;
        drop(is_running);

        tracing::info!("[SelfPlay] Iniciando ciclo de self-play training");

        let config = self.config.clone();
        let learning_engine = self.learning_engine.clone();
        let timing_predictor = self.timing_predictor.clone();
        let stats = self.stats.clone();
        let is_running = self.is_running.clone();

        tokio::spawn(async move {
            let mut interval = interval(Duration::from_millis(
                SelfPlayConfig::default().training_interval_ms,
            ));

            loop {
                interval.tick().await;

                // Verificar si está habilitado
                let current_config = config.lock().await;
                if !current_config.enabled {
                    drop(current_config);
                    continue;
                }
                let tasks_per_session = current_config.tasks_per_session;
                let variance = current_config.timing_variance_percent;
                drop(current_config);

                // Verificar si sigue corriendo
                let running = is_running.lock().await;
                if !*running {
                    drop(running);
                    break;
                }
                drop(running);

                // Ejecutar sesión de self-play
                let session_stats = SelfPlayTrainingEngine::run_training_session(
                    learning_engine.clone(),
                    timing_predictor.clone(),
                    tasks_per_session,
                    variance,
                )
                .await;

                // Actualizar estadísticas
                let mut stats_guard = stats.lock().await;
                stats_guard.total_sessions += 1;
                stats_guard.total_tasks_generated += session_stats.tasks_generated;
                stats_guard.average_prediction_error_ms = session_stats.avg_error_ms;
                stats_guard.average_accuracy_percent = session_stats.avg_accuracy;
                stats_guard.last_session_at = crate::modules::performance_metrics::now_ms();
                stats_guard.is_running = true;
                let session_num = stats_guard.total_sessions;
                drop(stats_guard);

                tracing::info!(
                    "[SelfPlay] Sesión #{} completada: {} tareas, accuracy {:.1}%",
                    session_num,
                    session_stats.tasks_generated,
                    session_stats.avg_accuracy
                );
            }
        });
    }

    /// Detener el ciclo de self-play
    pub async fn stop(&self) {
        let mut is_running = self.is_running.lock().await;
        *is_running = false;
        drop(is_running);

        let mut stats = self.stats.lock().await;
        stats.is_running = false;
        drop(stats);

        tracing::info!("[SelfPlay] Detenido");
    }

    /// Ejecutar una sesión de self-play
    async fn run_training_session(
        learning_engine: Arc<LearningEngine>,
        timing_predictor: Arc<TimingPredictor>,
        tasks_count: usize,
        variance_percent: f64,
    ) -> SessionStats {
        let mut total_error_ms: f64 = 0.0;
        let mut total_accuracy: f64 = 0.0;
        let mut tasks_generated = 0;

        // Tipos de tareas sintéticas (incluye soberanía económica y blindaje adversarial estilo AlphaGo)
        let task_types = vec![
            "code_generation",
            "image_generation",
            "video_generation",
            "analysis",
            "optimization",
            "financial_sovereignty_simulation",
            "adversarial_shield_counterplay",
        ];

        for i in 0..tasks_count {
            // Generar tarea sintética
            let task_type = task_types[i % task_types.len()].to_string();
            let task_id = format!(
                "self-play-{}-{}",
                crate::modules::performance_metrics::now_ms(),
                i
            );

            // Simular tiempo base según tipo de tarea
            let base_duration = match task_type.as_str() {
                "code_generation" => 5000,                  // 5s
                "image_generation" => 3000,                 // 3s
                "video_generation" => 10000,                // 10s
                "analysis" => 2000,                         // 2s
                "optimization" => 4000,                     // 4s
                "financial_sovereignty_simulation" => 2500, // 2.5s Monte Carlo Cap Table
                "adversarial_shield_counterplay" => 3500,   // 3.5s MCTS Clause Counterplay
                _ => 3000,
            };

            // Obtener predicción del TimingPredictor
            let prediction = timing_predictor.predict_step_duration(&task_type).await;
            let predicted_duration = prediction.map(|p| p.predicted_ms).unwrap_or(base_duration);

            // Simular tiempo real con variación aleatoria (crear rng dentro del loop para evitar problema Send)
            let variance_factor = {
                let mut rng = rand::rng();
                1.0 + (rng.random_range(-variance_percent..variance_percent) / 100.0)
            };
            let actual_duration = (base_duration as f64 * variance_factor) as u64;

            // Calcular error y accuracy
            let error_ms = (actual_duration as i64 - predicted_duration as i64).abs() as f64;
            let accuracy = if predicted_duration > 0 {
                let percent_error = (error_ms / predicted_duration as f64) * 100.0;
                100.0 - percent_error.min(100.0)
            } else {
                0.0
            };

            // Crear ExecutionMetrics para el LearningEngine
            let now = crate::modules::performance_metrics::now_ms();
            let execution_metrics = ExecutionMetrics {
                execution_id: task_id.clone(),
                user_id: "self-play-engine".to_string(),
                total_duration_ms: actual_duration,
                steps: vec![crate::modules::performance_metrics::StepMetric {
                    step_name: task_type.clone(),
                    duration_ms: actual_duration,
                    status: "success".to_string(),
                    timestamp: now,
                }],
                cache: crate::modules::performance_metrics::CacheMetric {
                    total_queries: 0,
                    cache_hits: 0,
                    cache_misses: 0,
                    hit_rate: 0.0,
                },
                api_calls: vec![],
                error_count: 0,
                started_at: now,
                completed_at: now + actual_duration,
            };

            // Enviar feedback al LearningEngine
            learning_engine.process_feedback(execution_metrics).await;

            // Acumular estadísticas
            total_error_ms += error_ms;
            total_accuracy += accuracy;
            tasks_generated += 1;

            tracing::debug!(
                "[SelfPlay] Tarea {}: tipo={}, pred={}ms, actual={}ms, error={}ms, accuracy={:.1}%",
                i,
                task_type,
                predicted_duration,
                actual_duration,
                error_ms,
                accuracy
            );
        }

        SessionStats {
            tasks_generated,
            avg_error_ms: total_error_ms / tasks_count as f64,
            avg_accuracy: total_accuracy / tasks_count as f64,
        }
    }

    /// Obtener estadísticas de self-play
    pub async fn get_stats(&self) -> SelfPlayStats {
        let stats = self.stats.lock().await;
        stats.clone()
    }

    /// Actualizar configuración
    pub async fn update_config(&self, new_config: SelfPlayConfig) {
        let mut config = self.config.lock().await;
        *config = new_config;
        drop(config);
        tracing::info!("[SelfPlay] Configuración actualizada");
    }

    /// Obtener configuración actual
    pub async fn get_config(&self) -> SelfPlayConfig {
        let config = self.config.lock().await;
        config.clone()
    }

    /// Ejecutar una sesión manual de self-play (para testing)
    pub async fn run_manual_session(&self, tasks_count: usize) -> SessionStats {
        let config = self.config.lock().await;
        let variance = config.timing_variance_percent;
        drop(config);

        SelfPlayTrainingEngine::run_training_session(
            self.learning_engine.clone(),
            self.timing_predictor.clone(),
            tasks_count,
            variance,
        )
        .await
    }
}

// ============================================================================
// HELPER TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionStats {
    pub tasks_generated: u64,
    pub avg_error_ms: f64,
    pub avg_accuracy: f64,
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_self_play_session() {
        // Este test requiere una instancia de LearningEngine y TimingPredictor
        // Se deja como placeholder para integración completa
        tracing::info!("[SelfPlay Test] Session test placeholder");
    }

    #[test]
    fn test_config_default() {
        let config = SelfPlayConfig::default();
        assert_eq!(config.training_interval_ms, 60000);
        assert_eq!(config.tasks_per_session, 10);
        assert!(config.enabled);
        assert_eq!(config.timing_variance_percent, 20.0);
    }
}
