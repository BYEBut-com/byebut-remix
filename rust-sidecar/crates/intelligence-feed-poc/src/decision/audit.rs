//! Audit and Reproducibility Features
//!
//! - Source tracking: record all consulted sources with timestamps
//! - Reproducibility snapshots: store analysis inputs and configuration
//! - Decision comparison: compare two reportes side-by-side
//!
//! Requirements: 13.1-13.5

use crate::persistencia::models::ReporteDecision;
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde_json::json;
use std::collections::HashMap;
use uuid::Uuid;

/// Registro de fuente consultada durante análisis
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct FuenteConsultada {
    /// Nombre de la fuente
    pub nombre: String,
    /// URL de la fuente
    pub url: String,
    /// Timestamp de fetch
    pub timestamp: DateTime<Utc>,
    /// HTTP response code (si aplica)
    pub response_code: Option<u16>,
    /// Error si falló el fetch
    pub error: Option<String>,
}

/// Snapshot de inputs para reproducibilidad
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct InputsSnapshot {
    /// Insight ID
    pub insight_id: Uuid,
    /// Metadata del insight (costo, beneficio, etc)
    pub insight_metadata: serde_json::Value,
    /// Umbrales de configuración al momento de la decisión
    pub umbrales_config: serde_json::Value,
    /// Versión de Rust
    pub rust_version: String,
    /// Versiones de crates principales
    pub crate_versions: HashMap<String, String>,
    /// Timestamp del snapshot
    pub timestamp: DateTime<Utc>,
}

/// Comparación entre dos reportes de decisión
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ComparacionDecisiones {
    /// ID del reporte A
    pub reporte_a_id: Uuid,
    /// ID del reporte B
    pub reporte_b_id: Uuid,
    /// Timestamp del reporte A
    pub timestamp_a: DateTime<Utc>,
    /// Timestamp del reporte B
    pub timestamp_b: DateTime<Utc>,
    /// Diferencias en puntajes
    pub diferencias_puntajes: serde_json::Value,
    /// Diferencias en umbrales
    pub diferencias_umbrales: serde_json::Value,
    /// Explicación de por qué la decisión cambió
    pub explicacion_cambio: String,
}

/// Funciones de audit y reproducibilidad
pub struct AuditFeatures;

impl AuditFeatures {
    /// Agregar fuentes consultadas al metadata del reporte
    ///
    /// Requirement 13.3: Record all consulted sources in metadata.fuentes_consultadas
    pub fn agregar_fuentes_consultadas(
        reporte: &mut ReporteDecision,
        fuentes: Vec<FuenteConsultada>,
    ) -> Result<()> {
        let fuentes_json = serde_json::to_value(fuentes)?;
        
        // Asegurar que metadata es un objeto
        if !reporte.metadata.is_object() {
            reporte.metadata = json!({});
        }
        
        let metadata_obj = reporte.metadata.as_object_mut()
            .ok_or_else(|| anyhow::anyhow!("metadata no es un objeto JSON"))?;
        
        metadata_obj.insert("fuentes_consultadas".to_string(), fuentes_json);
        
        Ok(())
    }

    /// Crear snapshot de inputs para reproducibilidad
    ///
    /// Requirement 13.4: Store all analysis inputs in metadata.inputs_snapshot
    pub fn crear_inputs_snapshot(
        reporte: &mut ReporteDecision,
        insight_metadata: serde_json::Value,
        umbrales_config: serde_json::Value,
    ) -> Result<()> {
        let snapshot = InputsSnapshot {
            insight_id: reporte.insight_id,
            insight_metadata,
            umbrales_config,
            rust_version: env!("CARGO_PKG_RUST_VERSION").to_string(),
            crate_versions: Self::obtener_versiones_crates(),
            timestamp: Utc::now(),
        };
        
        let snapshot_json = serde_json::to_value(snapshot)?;
        
        // Asegurar que metadata es un objeto
        if !reporte.metadata.is_object() {
            reporte.metadata = json!({});
        }
        
        let metadata_obj = reporte.metadata.as_object_mut()
            .ok_or_else(|| anyhow::anyhow!("metadata no es un objeto JSON"))?;
        
        metadata_obj.insert("inputs_snapshot".to_string(), snapshot_json);
        
        Ok(())
    }

    /// Comparar dos reportes de decisión side-by-side
    ///
    /// Requirement 13.5: Compare two reportes and highlight differences
    pub fn comparar_reportes(
        reporte_a: &ReporteDecision,
        reporte_b: &ReporteDecision,
    ) -> Result<ComparacionDecisiones> {
        let mut diferencias_puntajes = serde_json::Map::new();
        let mut diferencias_umbrales = serde_json::Map::new();
        
        // Comparar puntajes de análisis
        Self::comparar_puntaje(
            &mut diferencias_puntajes,
            "roi_porcentaje",
            reporte_a.roi_porcentaje,
            reporte_b.roi_porcentaje,
        );
        
        Self::comparar_puntaje(
            &mut diferencias_puntajes,
            "monte_carlo_success_rate",
            reporte_a.monte_carlo_success_rate,
            reporte_b.monte_carlo_success_rate,
        );
        
        Self::comparar_puntaje(
            &mut diferencias_puntajes,
            "probabilidad_exito",
            reporte_a.probabilidad_exito,
            reporte_b.probabilidad_exito,
        );
        
        Self::comparar_puntaje(
            &mut diferencias_puntajes,
            "puntaje_matriz",
            reporte_a.puntaje_matriz,
            reporte_b.puntaje_matriz,
        );
        
        Self::comparar_puntaje(
            &mut diferencias_puntajes,
            "puntaje_etico",
            reporte_a.puntaje_etico,
            reporte_b.puntaje_etico,
        );
        
        Self::comparar_puntaje(
            &mut diferencias_puntajes,
            "puntaje_final",
            reporte_a.puntaje_final,
            reporte_b.puntaje_final,
        );
        
        // Generar explicación del cambio
        let explicacion = Self::generar_explicacion_cambio(
            reporte_a,
            reporte_b,
            &diferencias_puntajes,
        );
        
        Ok(ComparacionDecisiones {
            reporte_a_id: reporte_a.id,
            reporte_b_id: reporte_b.id,
            timestamp_a: reporte_a.creado_en,
            timestamp_b: reporte_b.creado_en,
            diferencias_puntajes: serde_json::Value::Object(diferencias_puntajes),
            diferencias_umbrales: serde_json::Value::Object(diferencias_umbrales),
            explicacion_cambio: explicacion,
        })
    }

    /// Comparar un puntaje específico entre dos reportes
    fn comparar_puntaje(
        mapa: &mut serde_json::Map<String, serde_json::Value>,
        nombre: &str,
        valor_a: Option<f64>,
        valor_b: Option<f64>,
    ) {
        match (valor_a, valor_b) {
            (Some(a), Some(b)) => {
                let diff = (b - a).abs();
                if diff > 0.01 {
                    mapa.insert(
                        nombre.to_string(),
                        json!({
                            "valor_a": a,
                            "valor_b": b,
                            "diferencia": diff,
                            "cambio": if b > a { "aumento" } else { "disminución" }
                        }),
                    );
                }
            }
            (Some(a), None) => {
                mapa.insert(
                    nombre.to_string(),
                    json!({
                        "valor_a": a,
                        "valor_b": null,
                        "nota": "valor desapareció en reporte B"
                    }),
                );
            }
            (None, Some(b)) => {
                mapa.insert(
                    nombre.to_string(),
                    json!({
                        "valor_a": null,
                        "valor_b": b,
                        "nota": "valor nuevo en reporte B"
                    }),
                );
            }
            (None, None) => {}
        }
    }

    /// Generar explicación de por qué la decisión cambió
    fn generar_explicacion_cambio(
        reporte_a: &ReporteDecision,
        reporte_b: &ReporteDecision,
        diferencias: &serde_json::Map<String, serde_json::Value>,
    ) -> String {
        let mut explicaciones = Vec::new();
        
        // Si la decisión cambió
        if reporte_a.decision != reporte_b.decision {
            explicaciones.push(format!(
                "Decisión cambió de '{}' a '{}'",
                reporte_a.decision, reporte_b.decision
            ));
        }
        
        // Si hay diferencias significativas en puntajes
        if !diferencias.is_empty() {
            let cambios: Vec<String> = diferencias
                .iter()
                .map(|(k, v)| {
                    if let Some(obj) = v.as_object() {
                        let valor_a = obj.get("valor_a").and_then(|v| v.as_f64()).unwrap_or(0.0);
                        let valor_b = obj.get("valor_b").and_then(|v| v.as_f64()).unwrap_or(0.0);
                        let cambio = obj.get("cambio").and_then(|v| v.as_str()).unwrap_or("cambio");
                        format!("{} de {:.2} a {:.2} ({})", k, valor_a, valor_b, cambio)
                    } else {
                        format!("{} cambió", k)
                    }
                })
                .collect();
            
            explicaciones.push(format!("Cambios en puntajes: {}", cambios.join(", ")));
        }
        
        // Si el tiempo entre reportes es significativo
        let tiempo_diferencia = reporte_b.creado_en.signed_duration_since(reporte_a.creado_en);
        if tiempo_diferencia.num_hours() > 24 {
            explicaciones.push(format!(
                "Reportes separados por {} horas (posible cambio en contexto)",
                tiempo_diferencia.num_hours()
            ));
        }
        
        if explicaciones.is_empty() {
            "No se detectaron cambios significativos entre los reportes".to_string()
        } else {
            explicaciones.join("; ")
        }
    }

    /// Obtener versiones de crates principales
    fn obtener_versiones_crates() -> HashMap<String, String> {
        let mut versiones = HashMap::new();
        
        // Versiones de crates principales (hardcoded por simplicidad)
        versiones.insert("sqlx".to_string(), env!("CARGO_PKG_VERSION").to_string());
        versiones.insert("tokio".to_string(), "1.0".to_string());
        versiones.insert("serde".to_string(), "1.0".to_string());
        versiones.insert("chrono".to_string(), "0.4".to_string());
        versiones.insert("uuid".to_string(), "1.0".to_string());
        
        versiones
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::persistencia::models::ReporteDecision;
    use chrono::Utc;
    use uuid::Uuid;

    fn crear_reporte_test(id: Uuid, puntaje_final: Option<f64>) -> ReporteDecision {
        ReporteDecision {
            id,
            insight_id: Uuid::new_v4(),
            roi_porcentaje: Some(300.0),
            payback_period_meses: Some(6.0),
            monte_carlo_success_rate: Some(0.75),
            monte_carlo_percentiles: None,
            probabilidad_exito: Some(0.80),
            bayesian_prior: None,
            bayesian_posterior: None,
            variable_critica: None,
            sensibilidad_costo: None,
            sensibilidad_beneficio: None,
            puntaje_matriz: Some(75.0),
            matriz_criterios: None,
            intervalos_confianza: None,
            analogias: None,
            preguntas_socraticas: None,
            sesgos_detectados: None,
            puntaje_multinicho: None,
            dimensiones_nicho: None,
            precision_temporal: None,
            puntaje_etico: Some(8.0),
            principios_eticos: None,
            violaciones_eticas: None,
            advertencias_eticas: None,
            decision: "ejecutar_ahora".to_string(),
            razon: "Todos los criterios satisfechos".to_string(),
            puntaje_final,
            requiere_revision_humana: false,
            metadata: json!({}),
            creado_en: Utc::now(),
        }
    }

    #[test]
    fn test_agregar_fuentes_consultadas() {
        let mut reporte = crear_reporte_test(Uuid::new_v4(), Some(75.0));
        
        let fuentes = vec![
            FuenteConsultada {
                nombre: "NVD CVE".to_string(),
                url: "https://nvd.nist.gov".to_string(),
                timestamp: Utc::now(),
                response_code: Some(200),
                error: None,
            },
        ];
        
        AuditFeatures::agregar_fuentes_consultadas(&mut reporte, fuentes).unwrap();
        
        assert!(reporte.metadata.is_object());
        let metadata_obj = reporte.metadata.as_object().unwrap();
        assert!(metadata_obj.contains_key("fuentes_consultadas"));
    }

    #[test]
    fn test_crear_inputs_snapshot() {
        let mut reporte = crear_reporte_test(Uuid::new_v4(), Some(75.0));
        
        let insight_metadata = json!({"costo_implementacion": 2000.0});
        let umbrales_config = json!({"roi_minimo": 200.0});
        
        AuditFeatures::crear_inputs_snapshot(
            &mut reporte,
            insight_metadata,
            umbrales_config,
        ).unwrap();
        
        assert!(reporte.metadata.is_object());
        let metadata_obj = reporte.metadata.as_object().unwrap();
        assert!(metadata_obj.contains_key("inputs_snapshot"));
        
        let snapshot = &metadata_obj["inputs_snapshot"];
        assert!(snapshot.is_object());
        assert!(snapshot.as_object().unwrap().contains_key("insight_id"));
        assert!(snapshot.as_object().unwrap().contains_key("umbrales_config"));
    }

    #[test]
    fn test_comparar_reportes_sin_diferencias() {
        let reporte_a = crear_reporte_test(Uuid::new_v4(), Some(75.0));
        let reporte_b = crear_reporte_test(Uuid::new_v4(), Some(75.0));
        
        let comparacion = AuditFeatures::comparar_reportes(&reporte_a, &reporte_b).unwrap();
        
        assert!(comparacion.diferencias_puntajes.as_object().unwrap().is_empty());
        assert!(comparacion.explicacion_cambio.contains("No se detectaron cambios"));
    }

    #[test]
    fn test_comparar_reportes_con_diferencias() {
        let reporte_a = crear_reporte_a(Uuid::new_v4(), Some(75.0));
        let mut reporte_b = crear_reporte_test(Uuid::new_v4(), Some(85.0));
        reporte_b.roi_porcentaje = Some(400.0); // Diferencia significativa
        
        let comparacion = AuditFeatures::comparar_reportes(&reporte_a, &reporte_b).unwrap();
        
        assert!(!comparacion.diferencias_puntajes.as_object().unwrap().is_empty());
        assert!(comparacion.explicacion_cambio.contains("Cambios en puntajes"));
    }

    fn crear_reporte_a(id: Uuid, puntaje_final: Option<f64>) -> ReporteDecision {
        crear_reporte_test(id, puntaje_final)
    }
}
