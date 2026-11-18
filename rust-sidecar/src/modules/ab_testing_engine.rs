//! A/B Testing Engine - Motor de testing predictivo para optimización de conversión
//!
//! Este módulo implementa:
//! - Generación de variants basados en predicciones
//! - Track de métricas de conversión
//! - Statistical analysis para winner selection
//! - Auto-deploy de variantes ganadoras

use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

/// Configuración del A/B Testing Engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ABTestingConfig {
    pub min_sample_size: usize,
    pub confidence_level: f64,
    pub auto_deploy_threshold: f64,
    pub max_test_duration_hours: u64,
}

impl Default for ABTestingConfig {
    fn default() -> Self {
        Self {
            min_sample_size: 100,
            confidence_level: 0.95,
            auto_deploy_threshold: 0.8,
            max_test_duration_hours: 168, // 7 días
        }
    }
}

/// Variante de test A/B
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ABTestVariant {
    pub variant_id: String,
    pub name: String,
    pub description: String,
    pub changes: Vec<UIChange>,
    pub traffic_allocation: f64, // 0.0 a 1.0
    pub is_control: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UIChange {
    pub element: String,
    pub change_type: String,
    pub original_value: String,
    pub new_value: String,
}

/// Test A/B completo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ABTest {
    pub test_id: String,
    pub name: String,
    pub description: String,
    pub variants: Vec<ABTestVariant>,
    pub status: ABTestStatus,
    pub start_time: String,
    pub end_time: Option<String>,
    pub metrics: ABTestMetrics,
    pub winner: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ABTestStatus {
    Draft,
    Running,
    Paused,
    Completed,
    Analyzed,
    Deployed,
}

/// Métricas del test A/B
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ABTestMetrics {
    pub total_visitors: usize,
    pub total_conversions: usize,
    pub variant_metrics: HashMap<String, VariantMetrics>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VariantMetrics {
    pub visitors: usize,
    pub conversions: usize,
    pub conversion_rate: f64,
    pub statistical_significance: Option<f64>,
    pub confidence_interval: Option<ConfidenceInterval>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfidenceInterval {
    pub lower: f64,
    pub upper: f64,
}

/// Resultado del análisis estadístico
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatisticalAnalysis {
    pub winner: String,
    pub confidence: f64,
    pub improvement_percentage: f64,
    pub is_significant: bool,
    pub recommendation: TestRecommendation,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TestRecommendation {
    DeployWinner,
    ContinueTest,
    Inconclusive,
    StopTest,
}

/// A/B Testing Engine - Motor principal de testing
pub struct ABTestingEngine {
    config: ABTestingConfig,
    active_tests: HashMap<String, ABTest>,
    completed_tests: HashMap<String, ABTest>,
}

impl ABTestingEngine {
    pub fn new(config: ABTestingConfig) -> Self {
        Self {
            config,
            active_tests: HashMap::new(),
            completed_tests: HashMap::new(),
        }
    }

    /// Crear un nuevo test A/B basado en predicciones UI
    pub fn create_test_from_prediction(
        &mut self,
        prediction: &crate::extraordinary::ui_prediction_engine::UIPrediction,
    ) -> Result<ABTest> {
        let test_id = Uuid::new_v4().to_string();

        // Crear variantes basadas en predicciones de UI
        let control_variant = ABTestVariant {
            variant_id: format!("{}-control", test_id),
            name: "Control (Original)".to_string(),
            description: "Diseño actual sin cambios".to_string(),
            changes: vec![],
            traffic_allocation: 0.5,
            is_control: true,
        };

        let treatment_variant = ABTestVariant {
            variant_id: format!("{}-treatment", test_id),
            name: "Treatment (Optimized)".to_string(),
            description: "Diseño optimizado según predicciones".to_string(),
            changes: self.extract_ui_changes(prediction),
            traffic_allocation: 0.5,
            is_control: false,
        };

        let test = ABTest {
            test_id: test_id.clone(),
            name: format!(
                "UI Optimization Test - {}",
                chrono::Utc::now().format("%Y-%m-%d")
            ),
            description: "Test A/B para validar mejoras de interfaz predichas".to_string(),
            variants: vec![control_variant, treatment_variant],
            status: ABTestStatus::Draft,
            start_time: chrono::Utc::now().to_rfc3339(),
            end_time: None,
            metrics: ABTestMetrics {
                total_visitors: 0,
                total_conversions: 0,
                variant_metrics: HashMap::new(),
            },
            winner: None,
        };

        self.active_tests.insert(test_id.clone(), test.clone());
        Ok(test)
    }

    fn extract_ui_changes(
        &self,
        prediction: &crate::extraordinary::ui_prediction_engine::UIPrediction,
    ) -> Vec<UIChange> {
        let mut changes = Vec::new();

        // Extraer cambios de colores
        for color_improvement in &prediction.color_analysis.suggested_improvements {
            changes.push(UIChange {
                element: color_improvement.element.clone(),
                change_type: "color".to_string(),
                original_value: "current".to_string(),
                new_value: color_improvement
                    .suggested_foreground
                    .clone()
                    .unwrap_or_default(),
            });
        }

        // Extraer cambios de layout
        for layout_improvement in &prediction.layout_analysis.suggested_improvements {
            changes.push(UIChange {
                element: layout_improvement.area.clone(),
                change_type: "layout".to_string(),
                original_value: "current".to_string(),
                new_value: layout_improvement.change.clone(),
            });
        }

        // Extraer cambios de tipografía
        for typography_improvement in &prediction.typography_analysis.suggested_improvements {
            changes.push(UIChange {
                element: typography_improvement.element.clone(),
                change_type: "typography".to_string(),
                original_value: "current".to_string(),
                new_value: typography_improvement.font_size.clone().unwrap_or_default(),
            });
        }

        changes
    }

    /// Registrar un test creado externamente (API manual `/api/v1/ab-tests`).
    /// El engine solo exponía `create_test_from_prediction` (requiere
    /// UIPrediction); esta vía permite tests con variantes explícitas.
    pub fn register_test(&mut self, test: ABTest) -> Result<ABTest> {
        if test.variants.len() < 2 {
            anyhow::bail!("Un test A/B requiere al menos 2 variantes");
        }
        if self.active_tests.contains_key(&test.test_id)
            || self.completed_tests.contains_key(&test.test_id)
        {
            anyhow::bail!("test_id duplicado: {}", test.test_id);
        }
        self.active_tests.insert(test.test_id.clone(), test.clone());
        Ok(test)
    }

    /// Iniciar un test A/B
    pub fn start_test(&mut self, test_id: &str) -> Result<()> {
        if let Some(test) = self.active_tests.get_mut(test_id) {
            test.status = ABTestStatus::Running;
            test.start_time = chrono::Utc::now().to_rfc3339();
            Ok(())
        } else {
            Err(anyhow::anyhow!("Test no encontrado: {}", test_id))
        }
    }

    /// Registrar conversión para una variante
    pub fn record_conversion(&mut self, test_id: &str, variant_id: &str) -> Result<()> {
        if let Some(test) = self.active_tests.get_mut(test_id) {
            test.metrics.total_conversions += 1;

            if let Some(variant_metrics) = test.metrics.variant_metrics.get_mut(variant_id) {
                variant_metrics.conversions += 1;
                variant_metrics.conversion_rate =
                    variant_metrics.conversions as f64 / variant_metrics.visitors as f64;
            }

            Ok(())
        } else {
            Err(anyhow::anyhow!("Test no encontrado: {}", test_id))
        }
    }

    /// Registrar visita para una variante
    pub fn record_visit(&mut self, test_id: &str, variant_id: &str) -> Result<()> {
        if let Some(test) = self.active_tests.get_mut(test_id) {
            test.metrics.total_visitors += 1;

            test.metrics
                .variant_metrics
                .entry(variant_id.to_string())
                .or_insert_with(|| VariantMetrics {
                    visitors: 0,
                    conversions: 0,
                    conversion_rate: 0.0,
                    statistical_significance: None,
                    confidence_interval: None,
                })
                .visitors += 1;

            Ok(())
        } else {
            Err(anyhow::anyhow!("Test no encontrado: {}", test_id))
        }
    }

    /// Analizar resultados del test
    pub fn analyze_test(&self, test_id: &str) -> Result<StatisticalAnalysis> {
        let test = self
            .active_tests
            .get(test_id)
            .ok_or_else(|| anyhow::anyhow!("Test no encontrado: {}", test_id))?;

        if test.metrics.total_visitors < self.config.min_sample_size {
            return Ok(StatisticalAnalysis {
                winner: "control".to_string(),
                confidence: 0.0,
                improvement_percentage: 0.0,
                is_significant: false,
                recommendation: TestRecommendation::ContinueTest,
            });
        }

        // Análisis estadístico simplificado (en producción usar librería proper)
        let control_variant = test
            .variants
            .iter()
            .find(|v| v.is_control)
            .ok_or_else(|| anyhow::anyhow!("Test {} sin variante control", test_id))?;
        let treatment_variant = test
            .variants
            .iter()
            .find(|v| !v.is_control)
            .ok_or_else(|| anyhow::anyhow!("Test {} sin variante treatment", test_id))?;

        let control_metrics = test
            .metrics
            .variant_metrics
            .get(&control_variant.variant_id);
        let treatment_metrics = test
            .metrics
            .variant_metrics
            .get(&treatment_variant.variant_id);

        if let (Some(control), Some(treatment)) = (control_metrics, treatment_metrics) {
            let control_rate = control.conversion_rate;
            let treatment_rate = treatment.conversion_rate;

            let improvement = if control_rate > 0.0 {
                ((treatment_rate - control_rate) / control_rate) * 100.0
            } else {
                0.0
            };

            let winner = if treatment_rate > control_rate {
                treatment_variant.variant_id.clone()
            } else {
                control_variant.variant_id.clone()
            };

            let confidence = self.calculate_statistical_significance(control, treatment);
            let is_significant = confidence >= self.config.confidence_level;

            let recommendation = if is_significant && improvement > 0.0 {
                if confidence >= self.config.auto_deploy_threshold {
                    TestRecommendation::DeployWinner
                } else {
                    TestRecommendation::ContinueTest
                }
            } else if is_significant && improvement < 0.0 {
                TestRecommendation::StopTest
            } else {
                TestRecommendation::Inconclusive
            };

            Ok(StatisticalAnalysis {
                winner,
                confidence,
                improvement_percentage: improvement,
                is_significant,
                recommendation,
            })
        } else {
            Err(anyhow::anyhow!("Métricas insuficientes para análisis"))
        }
    }

    fn calculate_statistical_significance(
        &self,
        control: &VariantMetrics,
        treatment: &VariantMetrics,
    ) -> f64 {
        // Cálculo simplificado de significancia estadística
        // En producción usar test de proporciones proper (z-test)

        if control.visitors == 0 || treatment.visitors == 0 {
            return 0.0;
        }

        let p1 = control.conversion_rate;
        let p2 = treatment.conversion_rate;
        let n1 = control.visitors as f64;
        let n2 = treatment.visitors as f64;

        let pooled_p = (control.conversions + treatment.conversions) as f64 / (n1 + n2);
        let se = (pooled_p * (1.0 - pooled_p) * (1.0 / n1 + 1.0 / n2)).sqrt();

        if se == 0.0 {
            return 0.0;
        }

        let z_score = (p2 - p1).abs() / se;

        // Convertir z-score a confidence (simplificado)
        let confidence = if z_score > 1.96 {
            0.95
        } else if z_score > 1.64 {
            0.90
        } else if z_score > 1.28 {
            0.80
        } else {
            z_score / 2.0 // Normalización aproximada
        };

        confidence.min(1.0)
    }

    /// Completar test y mover a archivo
    pub fn complete_test(&mut self, test_id: &str) -> Result<()> {
        if let Some(test) = self.active_tests.remove(test_id) {
            let mut completed_test = test;
            completed_test.status = ABTestStatus::Completed;
            completed_test.end_time = Some(chrono::Utc::now().to_rfc3339());

            self.completed_tests
                .insert(test_id.to_string(), completed_test);
            Ok(())
        } else {
            Err(anyhow::anyhow!("Test no encontrado: {}", test_id))
        }
    }

    /// Auto-deploy variante ganadora
    pub fn auto_deploy_winner(&mut self, test_id: &str) -> Result<bool> {
        let analysis = self.analyze_test(test_id)?;

        if matches!(analysis.recommendation, TestRecommendation::DeployWinner) {
            // En implementación completa, esto aplicaría los cambios ganadores
            // al código base usando el FrontendExecutor
            self.complete_test(test_id)?;
            Ok(true)
        } else {
            Ok(false)
        }
    }

    /// Obtener estado de todos los tests activos
    pub fn get_active_tests_status(&self) -> Vec<&ABTest> {
        self.active_tests.values().collect()
    }

    /// Obtener historial de tests completados
    pub fn get_completed_tests_history(&self) -> Vec<&ABTest> {
        self.completed_tests.values().collect()
    }
}

impl Default for ABTestingEngine {
    fn default() -> Self {
        Self::new(ABTestingConfig::default())
    }
}
