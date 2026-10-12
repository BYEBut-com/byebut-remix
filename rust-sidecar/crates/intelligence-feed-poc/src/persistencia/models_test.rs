//! Unit tests for models.rs
//! Validates that all structs and enums are correctly defined

#[cfg(test)]
mod tests {
    use super::super::models::*;
    use chrono::Utc;
    use uuid::Uuid;

    #[test]
    fn test_decision_enum_as_str() {
        assert_eq!(Decision::EjecutarAhora.as_str(), "ejecutar_ahora");
        assert_eq!(Decision::PedirAprobacion.as_str(), "pedir_aprobacion");
        assert_eq!(Decision::Omitir.as_str(), "omitir");
    }

    #[test]
    fn test_estado_validacion_enum_as_str() {
        assert_eq!(EstadoValidacion::Confirmado.as_str(), "confirmado");
        assert_eq!(EstadoValidacion::Controversial.as_str(), "controversial");
        assert_eq!(EstadoValidacion::NoValidado.as_str(), "no_validado");
        assert_eq!(EstadoValidacion::Desactualizado.as_str(), "desactualizado");
        assert_eq!(EstadoValidacion::Obsoleto.as_str(), "obsoleto");
    }

    #[test]
    fn test_tipo_feed_enum_as_str() {
        assert_eq!(TipoFeed::RSS.as_str(), "rss");
        assert_eq!(TipoFeed::JsonAPI.as_str(), "json_api");
        assert_eq!(TipoFeed::HtmlScraping.as_str(), "html_scraping");
    }

    #[test]
    fn test_nivel_confianza_enum_as_str() {
        assert_eq!(NivelConfianza::Bajo.as_str(), "bajo");
        assert_eq!(NivelConfianza::Medio.as_str(), "medio");
        assert_eq!(NivelConfianza::Alto.as_str(), "alto");
    }

    #[test]
    fn test_tipo_sesgo_enum_as_str() {
        assert_eq!(TipoSesgo::Recency.as_str(), "recency");
        assert_eq!(TipoSesgo::Confirmation.as_str(), "confirmation");
        assert_eq!(TipoSesgo::SunkCost.as_str(), "sunk_cost");
    }

    #[test]
    fn test_insight_struct_creation() {
        let insight = Insight {
            id: Uuid::new_v4(),
            fuente: "test_source".to_string(),
            titulo: "Test Title".to_string(),
            resumen: "Test summary".to_string(),
            url: "https://example.com".to_string(),
            categoria: "test".to_string(),
            puntaje_relevancia: 75.5,
            detectado_en: Utc::now(),
            keywords: vec!["TEST".to_string(), "EXAMPLE".to_string()],
            metadata: serde_json::json!({}),
            created_at: Utc::now(),
        };

        assert_eq!(insight.fuente, "test_source");
        assert_eq!(insight.puntaje_relevancia, 75.5);
        assert_eq!(insight.keywords.len(), 2);
    }

    #[test]
    fn test_fuente_feed_struct_creation() {
        let fuente = FuenteFeed {
            id: Uuid::new_v4(),
            nombre: "Test Feed".to_string(),
            url: "https://example.com/feed".to_string(),
            tipo_feed: "rss".to_string(),
            ultima_revision: None,
            intervalo_horas: 6,
            activo: true,
            created_at: Utc::now(),
        };

        assert_eq!(fuente.nombre, "Test Feed");
        assert_eq!(fuente.intervalo_horas, 6);
        assert!(fuente.activo);
    }

    #[test]
    fn test_decision_historica_struct_creation() {
        let decision = DecisionHistorica {
            id: Uuid::new_v4(),
            insight_original_id: Some(Uuid::new_v4()),
            decision_tomada: "ejecutar_ahora".to_string(),
            resultado_real: None,
            roi_estimado: Some(150.0),
            roi_real: None,
            tiempo_estimado_dias: Some(30.0),
            tiempo_real_dias: None,
            leccion_aprendida: None,
            creado_en: Utc::now(),
        };

        assert_eq!(decision.decision_tomada, "ejecutar_ahora");
        assert_eq!(decision.roi_estimado, Some(150.0));
    }

    #[test]
    fn test_reporte_decision_struct_creation() {
        let reporte = ReporteDecision {
            id: Uuid::new_v4(),
            insight_id: Uuid::new_v4(),
            roi_porcentaje: Some(120.0),
            payback_period_meses: Some(8.5),
            monte_carlo_success_rate: Some(0.85),
            monte_carlo_percentiles: Some(
                serde_json::json!({"p10": 50.0, "p50": 120.0, "p90": 180.0}),
            ),
            probabilidad_exito: Some(0.75),
            bayesian_prior: Some(0.5),
            bayesian_posterior: Some(0.82),
            variable_critica: Some("costo".to_string()),
            sensibilidad_costo: None,
            sensibilidad_beneficio: None,
            puntaje_matriz: Some(78.5),
            matriz_criterios: None,
            intervalos_confianza: None,
            analogias: None,
            preguntas_socraticas: None,
            sesgos_detectados: None,
            puntaje_multinicho: Some(7.5),
            dimensiones_nicho: None,
            precision_temporal: None,
            puntaje_etico: Some(8.2),
            principios_eticos: None,
            violaciones_eticas: None,
            advertencias_eticas: None,
            decision: "ejecutar_ahora".to_string(),
            razon: "ROI > 100%, low risk".to_string(),
            puntaje_final: Some(85.3),
            requiere_revision_humana: false,
            metadata: serde_json::json!({}),
            creado_en: Utc::now(),
        };

        assert_eq!(reporte.decision, "ejecutar_ahora");
        assert_eq!(reporte.roi_porcentaje, Some(120.0));
        assert_eq!(reporte.puntaje_etico, Some(8.2));
        assert!(!reporte.requiere_revision_humana);
    }

    #[test]
    fn test_validacion_cruzada_struct_creation() {
        let validacion = ValidacionCruzada {
            id: Uuid::new_v4(),
            insight_id: Uuid::new_v4(),
            fuentes_confirmatorias: Some(serde_json::json!([])),
            fuentes_contradictorias: Some(serde_json::json!([])),
            consenso_score: 85.0,
            fecha_primera_mencion: None,
            fecha_ultima_actualizacion: None,
            edad_dias: Some(5),
            factor_decay: Some(0.95),
            estado_validacion: "confirmado".to_string(),
            insight_reemplazo_id: None,
            creado_en: Utc::now(),
            actualizado_en: Utc::now(),
        };

        assert_eq!(validacion.consenso_score, 85.0);
        assert_eq!(validacion.estado_validacion, "confirmado");
        assert_eq!(validacion.factor_decay, Some(0.95));
    }

    #[test]
    fn test_enum_serialization() {
        // Test Decision serialization
        let decision_json = serde_json::to_string(&Decision::EjecutarAhora).unwrap();
        assert_eq!(decision_json, r#""ejecutar_ahora""#);

        // Test EstadoValidacion serialization
        let estado_json = serde_json::to_string(&EstadoValidacion::Confirmado).unwrap();
        assert_eq!(estado_json, r#""confirmado""#);

        // Test TipoFeed serialization
        let tipo_json = serde_json::to_string(&TipoFeed::RSS).unwrap();
        assert_eq!(tipo_json, r#""rss""#);

        // Test NivelConfianza serialization
        let nivel_json = serde_json::to_string(&NivelConfianza::Alto).unwrap();
        assert_eq!(nivel_json, r#""alto""#);

        // Test TipoSesgo serialization
        let sesgo_json = serde_json::to_string(&TipoSesgo::Recency).unwrap();
        assert_eq!(sesgo_json, r#""recency""#);
    }

    #[test]
    fn test_enum_deserialization() {
        // Test Decision deserialization
        let decision: Decision = serde_json::from_str(r#""ejecutar_ahora""#).unwrap();
        assert_eq!(decision, Decision::EjecutarAhora);

        // Test EstadoValidacion deserialization
        let estado: EstadoValidacion = serde_json::from_str(r#""confirmado""#).unwrap();
        assert_eq!(estado, EstadoValidacion::Confirmado);

        // Test TipoFeed deserialization
        let tipo: TipoFeed = serde_json::from_str(r#""rss""#).unwrap();
        assert_eq!(tipo, TipoFeed::RSS);

        // Test NivelConfianza deserialization
        let nivel: NivelConfianza = serde_json::from_str(r#""alto""#).unwrap();
        assert_eq!(nivel, NivelConfianza::Alto);

        // Test TipoSesgo deserialization
        let sesgo: TipoSesgo = serde_json::from_str(r#""recency""#).unwrap();
        assert_eq!(sesgo, TipoSesgo::Recency);
    }
}
