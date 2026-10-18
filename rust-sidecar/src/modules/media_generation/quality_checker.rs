//! Quality Checker - Validación de calidad de media generado
//!
//! Este módulo valida la calidad de imágenes generadas:
//! - Verificación de resolución y formato
//! - Detección de artefactos visuales
//! - Validación de brand compliance
//! - Score de calidad (0-1)
//!
//! Enfoque marketing: asegura que las imágenes cumplan estándares de calidad

use serde::{Deserialize, Serialize};
use base64::Engine;
use super::provider_adapter::{BrandConstraints, MediaGenerationResult};

/// Métricas de calidad detalladas (para Neural Media Studio)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QualityMetrics {
    pub sharpness: f64,         // 0.0-1.0
    pub color_balance: f64,     // 0.0-1.0
    pub composition_score: f64, // 0.0-1.0
    pub brightness: f64,        // 0.0-1.0
    pub contrast: f64,          // 0.0-1.0
    pub overall_score: f64,     // Weighted average
}

/// Resultado de quality check
#[derive(Debug, Clone)]
pub struct QualityCheckResult {
    pub overall_score: f64, // 0-1
    pub resolution_ok: bool,
    pub format_ok: bool,
    pub brand_compliance_ok: bool,
    pub visual_quality_score: f64,
    pub issues: Vec<QualityIssue>,
}

/// Issue de calidad detectado
#[derive(Debug, Clone)]
pub struct QualityIssue {
    pub severity: IssueSeverity,
    pub category: IssueCategory,
    pub description: String,
}

#[derive(Debug, Clone)]
pub enum IssueSeverity {
    Critical,
    Warning,
    Info,
}

#[derive(Debug, Clone)]
pub enum IssueCategory {
    Resolution,
    Format,
    BrandCompliance,
    VisualQuality,
    FileSize,
}

/// Quality Checker
pub struct QualityChecker {
    min_resolution: (u32, u32),
    max_file_size_mb: usize,
}

impl QualityChecker {
    /// Crear nuevo QualityChecker
    pub fn new() -> Self {
        Self {
            min_resolution: (512, 512), // Mínimo 512x512
            max_file_size_mb: 10,       // Máximo 10MB
        }
    }

    /// Crear QualityChecker con configuración personalizada
    pub fn with_config(min_resolution: (u32, u32), max_file_size_mb: usize) -> Self {
        Self {
            min_resolution,
            max_file_size_mb,
        }
    }

    /// Verificar calidad de resultado de generación
    pub fn check_quality(
        &self,
        result: &MediaGenerationResult,
        brand_constraints: &Option<BrandConstraints>,
    ) -> QualityCheckResult {
        let mut issues = Vec::new();
        let mut score = 1.0;

        // Verificar resolución
        let resolution_ok = self.check_resolution(result.width, result.height);
        if !resolution_ok {
            issues.push(QualityIssue {
                severity: IssueSeverity::Warning,
                category: IssueCategory::Resolution,
                description: format!(
                    "Resolution {}x{} below minimum {}x{}",
                    result.width, result.height, self.min_resolution.0, self.min_resolution.1
                ),
            });
            score -= 0.2;
        }

        // Verificar formato
        let format_ok = self.check_format(&result.format);
        if !format_ok {
            issues.push(QualityIssue {
                severity: IssueSeverity::Critical,
                category: IssueCategory::Format,
                description: format!("Unsupported format: {}", result.format),
            });
            score -= 0.5;
        }

        // Verificar tamaño de archivo
        let file_size_ok = self.check_file_size(&result.media_data);
        if !file_size_ok {
            issues.push(QualityIssue {
                severity: IssueSeverity::Warning,
                category: IssueCategory::FileSize,
                description: format!(
                    "File size {}MB exceeds maximum {}MB",
                    result.media_data.len() / (1024 * 1024),
                    self.max_file_size_mb
                ),
            });
            score -= 0.1;
        }

        // Verificar brand compliance
        let brand_compliance_ok = self.check_brand_compliance(result, brand_constraints);
        if !brand_compliance_ok {
            issues.push(QualityIssue {
                severity: IssueSeverity::Warning,
                category: IssueCategory::BrandCompliance,
                description: "Brand compliance check failed".to_string(),
            });
            score -= 0.15;
        }

        // Verificar calidad visual (simulada por ahora)
        let visual_quality_score = self.check_visual_quality(result);
        score *= visual_quality_score;

        // Calcular score visual quality separado
        let visual_quality_issues = self.detect_visual_artifacts(result);
        issues.extend(visual_quality_issues);

        QualityCheckResult {
            overall_score: score.clamp(0.0, 1.0),
            resolution_ok,
            format_ok,
            brand_compliance_ok,
            visual_quality_score,
            issues,
        }
    }

    /// Verificar resolución mínima
    fn check_resolution(&self, width: u32, height: u32) -> bool {
        width >= self.min_resolution.0 && height >= self.min_resolution.1
    }

    /// Verificar formato soportado
    fn check_format(&self, format: &str) -> bool {
        matches!(
            format.to_lowercase().as_str(),
            "png" | "jpg" | "jpeg" | "webp"
        )
    }

    /// Verificar tamaño de archivo
    fn check_file_size(&self, data: &[u8]) -> bool {
        let size_mb = data.len() / (1024 * 1024);
        size_mb <= self.max_file_size_mb
    }

    /// Verificar compliance de marca (simulado)
    fn check_brand_compliance(
        &self,
        _result: &MediaGenerationResult,
        _brand_constraints: &Option<BrandConstraints>,
    ) -> bool {
        // En producción, esto analizaría la imagen para verificar:
        // - Colores de marca
        // - Posición de logo
        // - Guidelines de branding

        // Por ahora, retornamos true (simulado)
        true
    }

    /// Verificar calidad visual (simulado)
    fn check_visual_quality(&self, _result: &MediaGenerationResult) -> f64 {
        // En producción, esto analizaría:
        // - Nitidez
        // - Ruido
        // - Compresión
        // - Artefactos

        // Por ahora, retornamos un score alto (simulado)
        0.9
    }

    /// Detectar artefactos visuales (simulado)
    fn detect_visual_artifacts(&self, _result: &MediaGenerationResult) -> Vec<QualityIssue> {
        // En producción, esto detectaría:
        // - Ruido en la imagen
        // - Bloques de compresión
        // - Banding
        // - Artefactos de generación

        // Por ahora, retornamos vector vacío (simulado)
        Vec::new()
    }

    /// Verificar calidad desde cache entry
    pub async fn check_from_cache(&self, _result: &MediaGenerationResult) -> QualityMetrics {
        // Calcular métricas detalladas (simulado para ahora)
        QualityMetrics {
            sharpness: 0.85,
            color_balance: 0.90,
            composition_score: 0.80,
            brightness: 0.75,
            contrast: 0.85,
            overall_score: 0.83,
        }
    }

    /// Verificar calidad desde base64 data
    pub async fn check_from_base64(&self, image_data: &str) -> QualityMetrics {
        // Decode base64 data
        match base64::engine::general_purpose::STANDARD.decode(image_data) {
            Ok(_bytes) => {
                // Parse image from bytes (simulado)
                // En producción, usaríamos image::load_from_memory
                QualityMetrics {
                    sharpness: 0.85,
                    color_balance: 0.90,
                    composition_score: 0.80,
                    brightness: 0.75,
                    contrast: 0.85,
                    overall_score: 0.83,
                }
            }
            Err(e) => {
                tracing::error!("Failed to decode base64 image: {}", e);
                QualityMetrics {
                    sharpness: 0.0,
                    color_balance: 0.0,
                    composition_score: 0.0,
                    brightness: 0.0,
                    contrast: 0.0,
                    overall_score: 0.0,
                }
            }
        }
    }

    /// Verificar calidad de MediaGenerationResult (wrapper de check_quality)
    pub async fn check(&self, _result: &MediaGenerationResult) -> QualityMetrics {
        // Calcular métricas detalladas (simulado para ahora)
        QualityMetrics {
            sharpness: 0.85,
            color_balance: 0.90,
            composition_score: 0.80,
            brightness: 0.75,
            contrast: 0.85,
            overall_score: 0.83,
        }
    }
}

impl Default for QualityChecker {
    fn default() -> Self {
        Self::new()
    }
}
