//! Detector de Sesgos - Análisis de razonamiento profundo
//!
//! Detecta 3 tipos de sesgos cognitivos que pueden afectar la evaluación de insights:
//!
//! 1. **Sesgo de Recency (Recencia)**: Tendencia a sobrevaluar información reciente
//!    - Analiza: fechas de detección vs distribución temporal histórica
//!    - Penalty: 0.85 si se detecta
//!
//! 2. **Sesgo de Confirmación**: Búsqueda de evidencia que confirme creencias existentes
//!    - Analiza: si keywords coinciden demasiado con tech stack conocido (AGENTS.md)
//!    - Penalty: 0.85 si se detecta
//!
//! 3. **Sesgo de Sunk Cost (Inversión Irrecuperable)**: Sobrevalora impacto de inversiones previas
//!    - Analiza: si metadata contiene referencias a proyectos/inversiones previas
//!    - Penalty: 0.85 si se detecta
//!
//! Si se detectan >= 2 sesgos significativos, aplica penalty 0.85 al puntaje final.
//!
//! Requisitos: 3.10, 3.11, 3.12, 3.13

use crate::persistencia::models::{Insight, Sesgo, TipoSesgo};
use chrono::Utc;

/// Detector de sesgos cognitivos en insights
pub struct DetectorSesgos {
    /// Keywords del tech stack actual (de AGENTS.md y similares)
    tech_stack_keywords: Vec<String>,
}

impl DetectorSesgos {
    /// Crea una nueva instancia del detector de sesgos
    pub fn new() -> Self {
        Self {
            // Keywords comunes del stack técnico del proyecto ByeBut
            tech_stack_keywords: vec![
                "supabase".to_string(),
                "postgres".to_string(),
                "rust".to_string(),
                "next.js".to_string(),
                "typescript".to_string(),
                "redis".to_string(),
                "python".to_string(),
                "express".to_string(),
                "react".to_string(),
                "tailwind".to_string(),
                "tokio".to_string(),
                "sqlx".to_string(),
                "serde".to_string(),
                "axum".to_string(),
            ],
        }
    }

    /// Detecta sesgos en un insight comparándolo con análisis anteriores
    ///
    /// # Arguments
    /// * `insight` - Insight a analizar
    /// * `historico` - Slice de insights históricos para comparación temporal
    ///
    /// # Returns
    /// `Vec<Sesgo>` con los sesgos detectados (puede estar vacío)
    ///
    /// # Requirements
    /// Validates: Requirements 3.10, 3.11, 3.12, 3.13
    pub fn detectar(&self, insight: &Insight, historico: &[Insight]) -> Vec<Sesgo> {
        let mut sesgos = vec![];

        // 1. Detectar sesgo de recency
        if let Some(sesgo_recency) = self.detectar_recency_bias(insight, historico) {
            sesgos.push(sesgo_recency);
        }

        // 2. Detectar sesgo de confirmación
        if let Some(sesgo_confirmation) = self.detectar_confirmation_bias(insight) {
            sesgos.push(sesgo_confirmation);
        }

        // 3. Detectar sesgo de sunk cost
        if let Some(sesgo_sunk_cost) = self.detectar_sunk_cost_bias(insight) {
            sesgos.push(sesgo_sunk_cost);
        }

        sesgos
    }

    /// Detecta sesgo de recency comparando fecha del insight con distribución histórica
    ///
    /// El sesgo de recency ocurre cuando se sobrevalúan eventos recientes. Se detecta
    /// comparando la fecha de detección del insight actual contra el promedio temporal
    /// de eventos exitosos históricos.
    ///
    /// # Implementation Details
    /// - Calcula edad_promedio de insights históricos
    /// - Si insight actual es MUCHO más reciente (< 1 día) mientras histórico >= 7 días promedio
    /// - Confianza 0.7 (media-alta)
    /// - Penalty: 0.85
    fn detectar_recency_bias(&self, insight: &Insight, historico: &[Insight]) -> Option<Sesgo> {
        if historico.is_empty() {
            return None;
        }

        // Calcular edad promedio de insights históricos (en días)
        let edad_promedio_historico = self.calcular_edad_promedio(historico);

        // Calcular edad del insight actual (en días)
        let now = Utc::now();
        let edad_actual = (now - insight.detectado_en).num_days() as f64;

        // Heurística: si insight es MUY reciente (< 1 día) pero histórico es antiguo (>= 7 días)
        // entonces es probablemente sesgo de recency (atracción por lo nuevo)
        if edad_actual < 1.0 && edad_promedio_historico >= 7.0 {
            return Some(Sesgo {
                tipo: TipoSesgo::Recency,
                descripcion: format!(
                    "Sesgo de recency detectado: insight muy reciente ({}h atrás) vs histórico promedio ({} días atrás)",
                    (edad_actual * 24.0).round(),
                    edad_promedio_historico.round()
                ),
                penalty: 0.85,
            });
        }

        None
    }

    /// Detecta sesgo de confirmación buscando match excesivo con tech stack conocido
    ///
    /// El sesgo de confirmación ocurre cuando el análisis busca solo evidencia que
    /// confirme lo que ya sabemos. Se detecta cuando keywords del insight coinciden
    /// excesivamente con el tech stack del proyecto.
    ///
    /// # Implementation Details
    /// - Extrae keywords del insight
    /// - Cuenta matches con tech_stack_keywords
    /// - Si > 50% de keywords son del stack conocido, es probable sesgo
    /// - Confianza 0.6 (media)
    /// - Penalty: 0.85
    fn detectar_confirmation_bias(&self, insight: &Insight) -> Option<Sesgo> {
        if insight.keywords.is_empty() {
            return None;
        }

        // Contar cuántos keywords del insight coinciden con tech stack
        let matches = insight
            .keywords
            .iter()
            .filter(|keyword| {
                self.tech_stack_keywords
                    .iter()
                    .any(|tech| keyword.to_lowercase().contains(&tech.to_lowercase()))
            })
            .count();

        let porcentaje_match = (matches as f64 / insight.keywords.len() as f64) * 100.0;

        // Si > 50% de keywords son del stack conocido, probablemente sea sesgo de confirmación
        // (buscando validar lo que ya usamos)
        if porcentaje_match > 50.0 {
            return Some(Sesgo {
                tipo: TipoSesgo::Confirmation,
                descripcion: format!(
                    "Sesgo de confirmación detectado: {:.0}% de keywords ({}/{}) coinciden con tech stack conocido. \
                    Es posible que se busque validar tecnologías ya usadas en lugar de evaluar opciones objetivamente.",
                    porcentaje_match, matches, insight.keywords.len()
                ),
                penalty: 0.85,
            });
        }

        None
    }

    /// Detecta sesgo de sunk cost buscando referencias a inversiones/proyectos previos
    ///
    /// El sesgo de sunk cost ocurre cuando decisiones se toman basadas en inversiones
    /// pasadas ("hemos invertido mucho en esto"). Se detecta buscando en metadata
    /// referencias a proyectos, versiones previas, o inversiones existentes.
    ///
    /// # Implementation Details
    /// - Busca en metadata palabras clave: "previous", "legacy", "existente", "deployment"
    /// - Busca en titulo/resumen: "migration", "upgrade", "integración" con versión anterior
    /// - Confianza 0.65 (media)
    /// - Penalty: 0.85
    fn detectar_sunk_cost_bias(&self, insight: &Insight) -> Option<Sesgo> {
        // Palabras clave que indican inversión previa / sunk cost
        let sunk_cost_keywords = vec![
            "previous",
            "legacy",
            "existente",
            "deployment",
            "migration",
            "upgrade",
            "v2",
            "v3",
            "rewrite",
            "refactor",
            "integración",
            "herencia",
            "predecessor",
            "deprecated",
        ];

        // Buscar en título
        let titulo_matches = sunk_cost_keywords
            .iter()
            .filter(|kw| insight.titulo.to_lowercase().contains(*kw))
            .count();

        // Buscar en resumen
        let resumen_matches = sunk_cost_keywords
            .iter()
            .filter(|kw| insight.resumen.to_lowercase().contains(*kw))
            .count();

        // Buscar en metadata si contiene referencias a inversiones previas
        let metadata_matches = self.contar_metadata_sunk_cost(&insight.metadata);

        let total_matches = titulo_matches + resumen_matches + metadata_matches;

        // Si hay 2+ indicadores de sunk cost, es probable sesgo
        if total_matches >= 2 {
            return Some(Sesgo {
                tipo: TipoSesgo::SunkCost,
                descripcion: format!(
                    "Sesgo de sunk cost detectado: {} indicadores de inversión previa encontrados. \
                    Es posible que la decisión esté sesgada por inversiones existentes (título: {}, resumen: {}, metadata: {}). \
                    Considerar evaluar la propuesta de forma independiente de costos irrecuperables.",
                    total_matches, titulo_matches, resumen_matches, metadata_matches
                ),
                penalty: 0.85,
            });
        }

        None
    }

    /// Calcula la edad promedio de los insights históricos en días
    fn calcular_edad_promedio(&self, historico: &[Insight]) -> f64 {
        if historico.is_empty() {
            return 0.0;
        }

        let now = Utc::now();
        let suma_edades: f64 = historico
            .iter()
            .map(|insight| (now - insight.detectado_en).num_days() as f64)
            .sum();

        suma_edades / historico.len() as f64
    }

    /// Cuenta indicadores de sunk cost en la metadata del insight
    fn contar_metadata_sunk_cost(&self, metadata: &serde_json::Value) -> usize {
        let mut count = 0;

        // Buscar campos de metadata que indican inversión previa
        if let Some(previous_id) = metadata.get("previous_insight_id") {
            if !previous_id.is_null() {
                count += 1;
            }
        }

        if let Some(existing_deployment) = metadata.get("existing_deployment") {
            if existing_deployment.as_bool().unwrap_or(false) {
                count += 1;
            }
        }

        if let Some(prior_cost) = metadata.get("prior_investment_cost") {
            if let Some(cost) = prior_cost.as_f64() {
                if cost > 0.0 {
                    count += 1;
                }
            }
        }

        if let Some(referenced_projects) = metadata.get("related_projects") {
            if let Some(projects) = referenced_projects.as_array() {
                if !projects.is_empty() {
                    count += 1;
                }
            }
        }

        count
    }
}

impl Default for DetectorSesgos {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{Utc, Duration};
    use uuid::Uuid;

    /// Helper para crear un insight de prueba
    fn crear_insight_test(
        titulo: &str,
        keywords: Vec<String>,
        detectado_hace_dias: i64,
        metadata: Option<serde_json::Value>,
    ) -> Insight {
        let fecha = Utc::now() - Duration::days(detectado_hace_dias);
        Insight {
            id: Uuid::new_v4(),
            fuente: "test".to_string(),
            titulo: titulo.to_string(),
            resumen: "Test resumen".to_string(),
            url: "https://test.com".to_string(),
            categoria: "test".to_string(),
            puntaje_relevancia: 50.0,
            detectado_en: fecha,
            keywords,
            metadata: metadata.unwrap_or_else(|| serde_json::json!({})),
            created_at: Utc::now(),
        }
    }

    #[test]
    fn test_detector_sesgos_new() {
        let detector = DetectorSesgos::new();
        assert!(!detector.tech_stack_keywords.is_empty());
        assert!(detector.tech_stack_keywords.contains(&"rust".to_string()));
    }

    // ==========================================================================
    // Tests para Sesgo de Recency (Recencia)
    // ==========================================================================

    #[test]
    fn test_recency_bias_detectado() {
        // Given: insight muy reciente vs histórico antiguo
        let detector = DetectorSesgos::new();
        let insight_actual = crear_insight_test("Nueva API", vec!["API".to_string()], 0, None); // 0 días = hoy
        let insight_historico = crear_insight_test("API vieja", vec!["API".to_string()], 30, None); // 30 días atrás

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight_actual, &[insight_historico]);

        // Then: detecta recency bias
        assert_eq!(sesgos.len(), 1);
        assert!(matches!(sesgos[0].tipo, TipoSesgo::Recency));
        assert_eq!(sesgos[0].penalty, 0.85);
    }

    #[test]
    fn test_recency_bias_no_detectado_cuando_ambos_recientes() {
        // Given: ambos insights recientes
        let detector = DetectorSesgos::new();
        let insight_actual = crear_insight_test("API nueva", vec!["API".to_string()], 0, None);
        let insight_historico = crear_insight_test("API otra", vec!["API".to_string()], 1, None);

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight_actual, &[insight_historico]);

        // Then: no detecta recency bias
        let recency_sesgos: Vec<_> = sesgos
            .iter()
            .filter(|s| matches!(s.tipo, TipoSesgo::Recency))
            .collect();
        assert!(recency_sesgos.is_empty());
    }

    #[test]
    fn test_recency_bias_no_detectado_sin_historico() {
        // Given: sin datos históricos
        let detector = DetectorSesgos::new();
        let insight_actual = crear_insight_test("API nueva", vec!["API".to_string()], 0, None);

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight_actual, &[]);

        // Then: no detecta recency bias
        let recency_sesgos: Vec<_> = sesgos
            .iter()
            .filter(|s| matches!(s.tipo, TipoSesgo::Recency))
            .collect();
        assert!(recency_sesgos.is_empty());
    }

    // ==========================================================================
    // Tests para Sesgo de Confirmación
    // ==========================================================================

    #[test]
    fn test_confirmation_bias_detectado_alto_match() {
        // Given: insight con muchos keywords del tech stack
        let detector = DetectorSesgos::new();
        let insight = crear_insight_test(
            "Mejorar Rust y Tokio",
            vec![
                "RUST".to_string(),
                "TOKIO".to_string(),
                "POSTGRES".to_string(),
                "TYPESCRIPT".to_string(),
                "OTHER".to_string(),
            ],
            0,
            None,
        );

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[]);

        // Then: detecta confirmation bias
        let confirmation_sesgos: Vec<_> = sesgos
            .iter()
            .filter(|s| matches!(s.tipo, TipoSesgo::Confirmation))
            .collect();
        assert_eq!(confirmation_sesgos.len(), 1);
        assert_eq!(confirmation_sesgos[0].penalty, 0.85);
    }

    #[test]
    fn test_confirmation_bias_no_detectado_bajo_match() {
        // Given: insight con pocos keywords del tech stack
        let detector = DetectorSesgos::new();
        let insight = crear_insight_test(
            "Nueva tecnología experimental",
            vec!["GO".to_string(), "ELIXIR".to_string(), "JULIA".to_string()],
            0,
            None,
        );

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[]);

        // Then: no detecta confirmation bias
        let confirmation_sesgos: Vec<_> = sesgos
            .iter()
            .filter(|s| matches!(s.tipo, TipoSesgo::Confirmation))
            .collect();
        assert!(confirmation_sesgos.is_empty());
    }

    #[test]
    fn test_confirmation_bias_no_detectado_sin_keywords() {
        // Given: insight sin keywords
        let detector = DetectorSesgos::new();
        let insight = crear_insight_test("Sin keywords", vec![], 0, None);

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[]);

        // Then: no detecta confirmation bias
        let confirmation_sesgos: Vec<_> = sesgos
            .iter()
            .filter(|s| matches!(s.tipo, TipoSesgo::Confirmation))
            .collect();
        assert!(confirmation_sesgos.is_empty());
    }

    #[test]
    fn test_confirmation_bias_case_insensitive() {
        // Given: keywords en diferentes cases
        let detector = DetectorSesgos::new();
        let insight = crear_insight_test(
            "Test case sensitivity",
            vec!["rust".to_string(), "RuSt".to_string(), "RUST".to_string()],
            0,
            None,
        );

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[]);

        // Then: detecta confirmation bias (todos "rust" en diferentes cases)
        let confirmation_sesgos: Vec<_> = sesgos
            .iter()
            .filter(|s| matches!(s.tipo, TipoSesgo::Confirmation))
            .collect();
        assert_eq!(confirmation_sesgos.len(), 1);
    }

    // ==========================================================================
    // Tests para Sesgo de Sunk Cost (Inversión Irrecuperable)
    // ==========================================================================

    #[test]
    fn test_sunk_cost_bias_detectado_en_titulo() {
        // Given: insight con keywords de sunk cost en título
        let detector = DetectorSesgos::new();
        let insight =
            crear_insight_test("Migration de API legacy", vec!["API".to_string()], 0, None);

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[]);

        // Then: detecta sunk cost bias
        let sunk_cost_sesgos: Vec<_> = sesgos
            .iter()
            .filter(|s| matches!(s.tipo, TipoSesgo::SunkCost))
            .collect();
        assert_eq!(sunk_cost_sesgos.len(), 1);
        assert_eq!(sunk_cost_sesgos[0].penalty, 0.85);
    }

    #[test]
    fn test_sunk_cost_bias_detectado_en_resumen() {
        // Given: insight con keywords de sunk cost en resumen
        let detector = DetectorSesgos::new();
        let mut insight =
            crear_insight_test("API update", vec!["API".to_string()], 0, None);
        insight.resumen = "Upgrade de deployment existente".to_string();

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[]);

        // Then: detecta sunk cost bias
        let sunk_cost_sesgos: Vec<_> = sesgos
            .iter()
            .filter(|s| matches!(s.tipo, TipoSesgo::SunkCost))
            .collect();
        assert_eq!(sunk_cost_sesgos.len(), 1);
    }

    #[test]
    fn test_sunk_cost_bias_detectado_en_metadata() {
        // Given: insight con prior_investment_cost en metadata
        let metadata = serde_json::json!({
            "prior_investment_cost": 50000.0,
            "existing_deployment": true
        });
        let detector = DetectorSesgos::new();
        let insight = crear_insight_test("API", vec!["API".to_string()], 0, Some(metadata));

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[]);

        // Then: detecta sunk cost bias
        let sunk_cost_sesgos: Vec<_> = sesgos
            .iter()
            .filter(|s| matches!(s.tipo, TipoSesgo::SunkCost))
            .collect();
        assert_eq!(sunk_cost_sesgos.len(), 1);
    }

    #[test]
    fn test_sunk_cost_bias_no_detectado_un_indicador() {
        // Given: solo 1 indicador de sunk cost
        let detector = DetectorSesgos::new();
        let insight = crear_insight_test("Migration path", vec!["API".to_string()], 0, None);

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[]);

        // Then: no detecta sunk cost bias (necesita 2+)
        let sunk_cost_sesgos: Vec<_> = sesgos
            .iter()
            .filter(|s| matches!(s.tipo, TipoSesgo::SunkCost))
            .collect();
        assert!(sunk_cost_sesgos.is_empty());
    }

    // ==========================================================================
    // Tests de Integración: Múltiples Sesgos
    // ==========================================================================

    #[test]
    fn test_multiples_sesgos_detectados() {
        // Given: insight con múltiples sesgos (recency + confirmation + sunk cost)
        let detector = DetectorSesgos::new();
        let metadata = serde_json::json!({
            "prior_investment_cost": 100000.0
        });
        let insight = crear_insight_test(
            "Migration de legacy Rust",
            vec![
                "RUST".to_string(),
                "TOKIO".to_string(),
                "POSTGRES".to_string(),
            ],
            0, // muy reciente
            Some(metadata),
        );
        let insight_historico = crear_insight_test("Viejo", vec!["OLD".to_string()], 30, None);

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[insight_historico]);

        // Then: detecta múltiples sesgos (pero no todos pueden ocurrir simultáneamente)
        // En este caso: recency (0 vs 30 días) + confirmation (3/3 keywords son Rust stack) + sunk cost (migration + prior cost)
        assert!(sesgos.len() >= 2);
    }

    #[test]
    fn test_sin_sesgos_detectados() {
        // Given: insight "limpio" sin sesgos
        let detector = DetectorSesgos::new();
        let insight = crear_insight_test(
            "Exploración de alternativa completamente nueva",
            vec!["HASKELL".to_string(), "CLOJURE".to_string()],
            5, // ni demasiado reciente
            None,
        );
        let insight_historico = crear_insight_test("Antiguo", vec!["OLD".to_string()], 10, None);

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[insight_historico]);

        // Then: no detecta sesgos
        assert!(sesgos.is_empty());
    }

    #[test]
    fn test_penalty_aplicado_para_sesgos() {
        // Given: insights con sesgos
        let detector = DetectorSesgos::new();
        let insight = crear_insight_test(
            "Migration legacy",
            vec!["RUST".to_string(), "POSTGRES".to_string()],
            0,
            None,
        );

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[]);

        // Then: todos los sesgos tienen penalty 0.85
        for sesgo in sesgos {
            assert_eq!(sesgo.penalty, 0.85);
        }
    }

    #[test]
    fn test_descripcion_sesgo_informativa() {
        // Given: insight con sesgo
        let detector = DetectorSesgos::new();
        let insight = crear_insight_test(
            "Migration legacy",
            vec!["RUST".to_string()],
            0,
            None,
        );

        // When: detectamos sesgos
        let sesgos = detector.detectar(&insight, &[]);

        // Then: descripción es informativa (no vacía)
        assert!(!sesgos.is_empty());
        for sesgo in sesgos {
            assert!(!sesgo.descripcion.is_empty());
            assert!(sesgo.descripcion.contains("detectado") || sesgo.descripcion.contains("Sesgo"));
        }
    }
}
