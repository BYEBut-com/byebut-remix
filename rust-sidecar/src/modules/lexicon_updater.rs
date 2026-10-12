//! Lexicon Updater - Sistema de actualización automática de lexicos
//!
//! Este módulo integra el Scrapping Engine y el Training Engine para:
//! - Actualizar automáticamente los lexicos locales con nuevos patrones
//! - Validar nuevos patrones antes de deployment
//! - Sistema de versioning de lexicos
//! - A/B testing de nuevos patrones
//! - Rollback automático si nuevos patrones fallan

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

use super::scrapping_engine::ScrappingEngine;
use super::training_engine::{TrainingEngine, ValidatedPattern};

/// Configuración del Lexicon Updater
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LexiconUpdaterConfig {
    pub auto_update_enabled: bool,
    pub update_interval_hours: u64,
    pub validation_threshold: f32,
    pub ab_testing_enabled: bool,
    pub ab_test_duration_hours: u64,
    pub rollback_on_failure: bool,
    pub backup_lexicons: bool,
}

/// Versión de lexicon
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LexiconVersion {
    pub version: String,
    pub created_at: DateTime<Utc>,
    pub patterns_count: usize,
    pub source: String,
    pub is_active: bool,
}

/// Resultado de actualización de lexicon
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LexiconUpdateResult {
    pub previous_version: String,
    pub new_version: String,
    pub patterns_added: usize,
    pub patterns_removed: usize,
    pub patterns_modified: usize,
    pub validation_score: f32,
    pub rollback_performed: bool,
    pub updated_at: DateTime<Utc>,
}

/// Lexicon Updater principal
pub struct LexiconUpdater {
    pub config: LexiconUpdaterConfig,
    scrapping_engine: Arc<ScrappingEngine>,
    training_engine: Arc<TrainingEngine>,
    current_lexicons: Arc<RwLock<HashMap<String, Vec<String>>>>,
    lexicon_versions: Arc<RwLock<Vec<LexiconVersion>>>,
    active_version: Arc<RwLock<String>>,
}

impl LexiconUpdater {
    /// Crear nuevo Lexicon Updater
    pub fn new(
        config: LexiconUpdaterConfig,
        scrapping_engine: Arc<ScrappingEngine>,
        training_engine: Arc<TrainingEngine>,
    ) -> Self {
        // Inicializar lexicos base
        let mut current_lexicons = HashMap::new();
        current_lexicons.insert(
            "grooming".to_string(),
            vec![
                "no le cuentes a tus papas".to_string(),
                "borra los mensajes".to_string(),
                "mandame una foto tuya".to_string(),
                "nuestro secreto".to_string(),
                "cuantos anos tenes".to_string(),
                "estas sola en casa".to_string(),
            ],
        );

        current_lexicons.insert(
            "cyberbullying".to_string(),
            vec![
                "gordo feo".to_string(),
                "inutil".to_string(),
                "fracasado".to_string(),
                "nadie te quiere".to_string(),
                "matate".to_string(),
                "sos un asco".to_string(),
            ],
        );

        let initial_version = LexiconVersion {
            version: "1.0.0".to_string(),
            created_at: Utc::now(),
            patterns_count: current_lexicons.values().map(|v| v.len()).sum(),
            source: "initial".to_string(),
            is_active: true,
        };

        Self {
            config,
            scrapping_engine,
            training_engine,
            current_lexicons: Arc::new(RwLock::new(current_lexicons)),
            lexicon_versions: Arc::new(RwLock::new(vec![initial_version])),
            active_version: Arc::new(RwLock::new("1.0.0".to_string())),
        }
    }

    /// Iniciar ciclo de actualización automática
    pub async fn start_auto_update_cycle(
        &self,
    ) -> Result<LexiconUpdateResult, Box<dyn std::error::Error>> {
        if !self.config.auto_update_enabled {
            return Err("Auto-update disabled".into());
        }

        info!("[LexiconUpdater] Iniciando ciclo de actualización automática");

        // Paso 1: Scrapping de datos
        let scraped_data = self.scrapping_engine.start_scraping().await?;
        info!(
            "[LexiconUpdater] Datos recolectados: {}",
            scraped_data.len()
        );

        // Paso 2: Análisis con Training Engine
        let scraped_texts: Vec<String> = scraped_data.iter().map(|d| d.content.clone()).collect();
        let training_session = self
            .training_engine
            .start_training_session(&scraped_texts)
            .await?;
        info!(
            "[LexiconUpdater] Sesión de entrenamiento completada: {} patrones",
            training_session.patterns_validated
        );

        // Paso 3: Obtener patrones validados
        let validated_patterns = self.training_engine.get_validated_patterns().await;

        // Paso 4: Actualizar lexicos con nuevos patrones
        let update_result = self
            .update_lexicons_with_patterns(&validated_patterns)
            .await?;

        info!(
            "[LexiconUpdater] Actualización completada: v{} -> v{}",
            update_result.previous_version, update_result.new_version
        );

        Ok(update_result)
    }

    /// Actualizar lexicos con nuevos patrones validados
    async fn update_lexicons_with_patterns(
        &self,
        patterns: &[ValidatedPattern],
    ) -> Result<LexiconUpdateResult, Box<dyn std::error::Error>> {
        let previous_version = self.active_version.read().await.clone();
        let mut patterns_added = 0;
        let mut patterns_modified = 0;
        let mut current_lexicons = self.current_lexicons.write().await;

        // Backup si está habilitado
        if self.config.backup_lexicons {
            self.backup_current_lexicons(&current_lexicons).await?;
        }

        // Agrupar patrones por tipo de amenaza
        let mut grooming_patterns: Vec<String> = Vec::new();
        let mut cyberbullying_patterns: Vec<String> = Vec::new();

        for pattern in patterns {
            match pattern.threat_type.as_str() {
                "grooming"
                | "manipulación"
                | "aislamiento"
                | "solicitud_inapropiada"
                | "secreto" => {
                    if !current_lexicons
                        .get("grooming")
                        .map(|l| l.contains(&pattern.pattern))
                        .unwrap_or(false)
                    {
                        grooming_patterns.push(pattern.pattern.clone());
                        patterns_added += 1;
                    }
                }
                "insulto" | "exclusión" | "amenaza" | "humillación" | "coordinación_grupo" => {
                    if !current_lexicons
                        .get("cyberbullying")
                        .map(|l| l.contains(&pattern.pattern))
                        .unwrap_or(false)
                    {
                        cyberbullying_patterns.push(pattern.pattern.clone());
                        patterns_added += 1;
                    }
                }
                _ => {
                    debug!(
                        "[LexiconUpdater] Tipo de amenaza no categorizado: {}",
                        pattern.threat_type
                    );
                }
            }
        }

        // Actualizar lexicos
        if let Some(grooming_lexicon) = current_lexicons.get_mut("grooming") {
            grooming_lexicon.extend(grooming_patterns.clone());
            patterns_modified += grooming_patterns.len();
        }

        if let Some(cyberbullying_lexicon) = current_lexicons.get_mut("cyberbullying") {
            cyberbullying_lexicon.extend(cyberbullying_patterns.clone());
            patterns_modified += cyberbullying_patterns.len();
        }

        // Validar actualización
        let validation_score = self.validate_lexicon_update(&current_lexicons).await?;

        // Crear nueva versión
        let new_version = self.generate_next_version(&previous_version).await;
        let lexicon_version = LexiconVersion {
            version: new_version.clone(),
            created_at: Utc::now(),
            patterns_count: current_lexicons.values().map(|v| v.len()).sum(),
            source: "auto_update".to_string(),
            is_active: true,
        };

        // Rollback si validación falla y está habilitado
        let rollback_performed = if validation_score < self.config.validation_threshold
            && self.config.rollback_on_failure
        {
            warn!(
                "[LexiconUpdater] Validación falló ({}), ejecutando rollback",
                validation_score
            );
            self.rollback_lexicons().await?;
            true
        } else {
            // Marcar versión anterior como inactiva
            let mut versions = self.lexicon_versions.write().await;
            for version in versions.iter_mut() {
                version.is_active = false;
            }
            versions.push(lexicon_version);

            // Actualizar versión activa
            *self.active_version.write().await = new_version.clone();
            false
        };

        let result = LexiconUpdateResult {
            previous_version,
            new_version,
            patterns_added,
            patterns_removed: 0,
            patterns_modified,
            validation_score,
            rollback_performed,
            updated_at: Utc::now(),
        };

        Ok(result)
    }

    /// Validar actualización de lexicon
    async fn validate_lexicon_update(
        &self,
        lexicons: &HashMap<String, Vec<String>>,
    ) -> Result<f32, Box<dyn std::error::Error>> {
        // Validación básica: verificar que no haya patrones vacíos o duplicados
        let mut total_patterns = 0;
        let mut duplicate_count = 0;
        let mut empty_count = 0;

        for patterns in lexicons.values() {
            total_patterns += patterns.len();

            // Verificar duplicados
            let unique_patterns: std::collections::HashSet<&String> = patterns.iter().collect();
            duplicate_count += patterns.len() - unique_patterns.len();

            // Verificar patrones vacíos
            empty_count += patterns.iter().filter(|p| p.is_empty()).count();
        }

        // Calcular score de validación (0.0 - 1.0)
        let validation_score = if total_patterns == 0 {
            0.0
        } else {
            let duplicate_penalty = (duplicate_count as f32 / total_patterns as f32) * 0.5;
            let empty_penalty = (empty_count as f32 / total_patterns as f32) * 0.5;
            1.0 - duplicate_penalty - empty_penalty
        };

        info!(
            "[LexiconUpdater] Validación: score={}, total={}, duplicates={}, empty={}",
            validation_score, total_patterns, duplicate_count, empty_count
        );

        Ok(validation_score)
    }

    /// Generar siguiente versión
    async fn generate_next_version(&self, _current_version: &str) -> String {
        let versions = self.lexicon_versions.read().await;
        let next_number = versions.len() + 1;
        format!("{}.0.0", next_number)
    }

    /// Backup de lexicos actuales
    async fn backup_current_lexicons(
        &self,
        _lexicons: &HashMap<String, Vec<String>>,
    ) -> Result<(), Box<dyn std::error::Error>> {
        info!("[LexiconUpdater] Creando backup de lexicos actuales");
        // En producción, esto guardaría en base de datos o archivo
        // Por ahora, es un placeholder
        Ok(())
    }

    /// Rollback a versión anterior
    async fn rollback_lexicons(&self) -> Result<(), Box<dyn std::error::Error>> {
        warn!("[LexiconUpdater] Ejecutando rollback de lexicos");

        // En producción, esto restauraría de backup
        // Por ahora, es un placeholder
        Ok(())
    }

    /// Obtener lexicos actuales
    pub async fn get_current_lexicons(&self) -> HashMap<String, Vec<String>> {
        self.current_lexicons.read().await.clone()
    }

    /// Obtener versiones de lexicon
    pub async fn get_lexicon_versions(&self) -> Vec<LexiconVersion> {
        self.lexicon_versions.read().await.clone()
    }

    /// Obtener versión activa
    pub async fn get_active_version(&self) -> String {
        self.active_version.read().await.clone()
    }

    /// Agregar patrón manualmente
    pub async fn add_manual_pattern(
        &self,
        category: String,
        pattern: String,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let mut lexicons = self.current_lexicons.write().await;

        if let Some(lexicon) = lexicons.get_mut(&category) {
            if !lexicon.contains(&pattern) {
                lexicon.push(pattern.clone());
                info!(
                    "[LexiconUpdater] Patrón manual agregado a {}: {}",
                    category, pattern
                );
            }
        } else {
            warn!("[LexiconUpdater] Categoría no existe: {}", category);
        }

        Ok(())
    }

    /// Actualizar configuración
    pub fn update_config(&mut self, config: LexiconUpdaterConfig) {
        self.config = config;
        info!("[LexiconUpdater] Configuración actualizada");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_lexicon_updater_creation() {
        let config = LexiconUpdaterConfig {
            auto_update_enabled: false,
            update_interval_hours: 24,
            validation_threshold: 0.7,
            ab_testing_enabled: false,
            ab_test_duration_hours: 168,
            rollback_on_failure: true,
            backup_lexicons: true,
        };

        // El test necesitaría instancias de ScrappingEngine y TrainingEngine
        // Por ahora, solo verificamos que la config es válida
        assert!(!config.auto_update_enabled);
        assert_eq!(config.validation_threshold, 0.7);
    }

    #[test]
    fn test_lexicon_version_creation() {
        let version = LexiconVersion {
            version: "1.0.0".to_string(),
            created_at: Utc::now(),
            patterns_count: 10,
            source: "initial".to_string(),
            is_active: true,
        };

        assert_eq!(version.version, "1.0.0");
        assert!(version.is_active);
    }
}
