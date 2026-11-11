//! Motor de Decisión Automatizada
//!
//! Evalúa 8 umbrales configurables en orden secuencial y retorna decisión:
//! - EJECUTAR: todos los umbrales pasan
//! - POSPONER: algunos umbrales fallan pero son recuperables
//! - RECHAZAR: falla crítica (veto ético, obsoleto, controversial)
//!
//! Requirements: 7.1-7.16

use crate::config::Umbrales;
use crate::persistencia::models::{Decision, EstadoValidacion, ReporteDecision, ValidacionCruzada};
use anyhow::Result;
use serde_json::json;

#[cfg(test)]
use chrono::Utc;

/// Resultado de evaluación de decisión
#[derive(Debug, Clone)]
pub struct ResultadoDecision {
    /// Decisión final: EjecutarAhora, PedirAprobacion, Omitir
    pub decision: Decision,
    /// Razón en lenguaje natural explicando la decisión
    pub razon: String,
    /// Puntaje final ponderado 0-100
    pub puntaje_final: f64,
    /// Flag si requiere revisión humana
    pub requiere_revision_humana: bool,
    /// Umbrales que pasaron y fallaron (para auditoría)
    pub evaluacion_umbrales: serde_json::Value,
}

/// Motor de Decisión que evalúa umbrales y toma decisión automática
pub struct MotorDecision {
    umbrales: Umbrales,
}

impl MotorDecision {
    /// Crear nueva instancia de MotorDecision
    pub fn new(umbrales: Umbrales) -> Self {
        Self { umbrales }
    }

    /// Evaluar insight usando reporte de decisión y validación cruzada
    ///
    /// Retorna ResultadoDecision con:
    /// - Decision: EjecutarAhora | PedirAprobacion | Omitir
    /// - Razon: explicación detallada de la decisión
    /// - Puntaje_final: promedio ponderado de todos los análisis
    /// - RequiereRevisionHumana: true si decision = PedirAprobacion
    pub fn evaluar(
        &self,
        reporte: &ReporteDecision,
        validacion: &ValidacionCruzada,
    ) -> Result<ResultadoDecision> {
        let mut evaluacion = serde_json::Map::new();
        let mut razones_rechazos = Vec::new();
        let mut razones_postergaciones = Vec::new();
        let mut criterios_pasados = Vec::new();

        // ========================================================================
        // EVALUACIONES CRÍTICAS (pueden forzar OMITIR)
        // ========================================================================

        // 1. Veto ético: puntaje_etico < etico_min
        let puntaje_etico = reporte.puntaje_etico.unwrap_or(0.0);
        if puntaje_etico < self.umbrales.etico_min {
            evaluacion.insert(
                "etico".to_string(),
                json!({
                    "paso": false,
                    "valor": puntaje_etico,
                    "umbral": self.umbrales.etico_min,
                    "tipo": "critico"
                }),
            );
            razones_rechazos.push(format!(
                "Veto ético: puntaje {:.2} < mínimo {:.2}",
                puntaje_etico, self.umbrales.etico_min
            ));

            // Incluir advertencias éticas en la razón
            if let Some(advertencias) = &reporte.advertencias_eticas {
                if !advertencias.is_empty() {
                    razones_rechazos.push(format!("Advertencias: {}", advertencias.join("; ")));
                }
            }
        } else {
            evaluacion.insert(
                "etico".to_string(),
                json!({
                    "paso": true,
                    "valor": puntaje_etico,
                    "umbral": self.umbrales.etico_min,
                    "tipo": "critico"
                }),
            );
            criterios_pasados.push(format!("Ético: {:.2}/10", puntaje_etico));
        }

        // 2. Consenso controversial: consenso_score < 50 (RECHAZO CRÍTICO)
        if validacion.consenso_score < 50.0 {
            evaluacion.insert(
                "consenso_controversial".to_string(),
                json!({
                    "paso": false,
                    "valor": validacion.consenso_score,
                    "umbral": 50.0,
                    "tipo": "critico"
                }),
            );
            razones_rechazos.push(format!(
                "Insight controversial: consenso {:.1}% < 50%",
                validacion.consenso_score
            ));
        } else {
            evaluacion.insert(
                "consenso_controversial".to_string(),
                json!({
                    "paso": true,
                    "valor": validacion.consenso_score,
                    "umbral": 50.0,
                    "tipo": "critico"
                }),
            );
        }

        // 3. Estado obsoleto: estado_validacion = 'obsoleto' (RECHAZO CRÍTICO)
        let es_obsoleto = validacion.estado_validacion == EstadoValidacion::Obsoleto.as_str();
        if es_obsoleto {
            evaluacion.insert(
                "estado_obsoleto".to_string(),
                json!({
                    "paso": false,
                    "estado": validacion.estado_validacion,
                    "tipo": "critico"
                }),
            );
            razones_rechazos.push("Insight obsoleto".to_string());
        } else {
            evaluacion.insert(
                "estado_obsoleto".to_string(),
                json!({
                    "paso": true,
                    "estado": validacion.estado_validacion,
                    "tipo": "critico"
                }),
            );
        }

        // Si hay rechazos críticos, retornar OMITIR
        if !razones_rechazos.is_empty() {
            let razon = razones_rechazos.join("\n");
            return Ok(ResultadoDecision {
                decision: Decision::Omitir,
                razon,
                puntaje_final: 0.0,
                requiere_revision_humana: false,
                evaluacion_umbrales: serde_json::Value::Object(evaluacion),
            });
        }

        // ========================================================================
        // EVALUACIONES RECUPERABLES (pueden forzar POSPONER)
        // ========================================================================

        // 4. ROI mínimo: roi_porcentaje < roi_minimo
        let roi_porcentaje = reporte.roi_porcentaje.unwrap_or(0.0);
        if roi_porcentaje < self.umbrales.roi_minimo {
            evaluacion.insert(
                "roi".to_string(),
                json!({
                    "paso": false,
                    "valor": roi_porcentaje,
                    "umbral": self.umbrales.roi_minimo,
                    "tipo": "recuperable"
                }),
            );
            razones_postergaciones.push(format!(
                "ROI insuficiente: {:.1}% < {:.1}%",
                roi_porcentaje, self.umbrales.roi_minimo
            ));
        } else {
            evaluacion.insert(
                "roi".to_string(),
                json!({
                    "paso": true,
                    "valor": roi_porcentaje,
                    "umbral": self.umbrales.roi_minimo,
                    "tipo": "recuperable"
                }),
            );
            criterios_pasados.push(format!("ROI: {:.1}%", roi_porcentaje));
        }

        // 5. Éxito mínimo: probabilidad_exito < exito_minimo
        let probabilidad_exito = reporte.probabilidad_exito.unwrap_or(0.0);
        if probabilidad_exito < self.umbrales.exito_minimo {
            evaluacion.insert(
                "probabilidad_exito".to_string(),
                json!({
                    "paso": false,
                    "valor": probabilidad_exito,
                    "umbral": self.umbrales.exito_minimo,
                    "tipo": "recuperable"
                }),
            );
            razones_postergaciones.push(format!(
                "Probabilidad de éxito insuficiente: {:.1}% < {:.1}%",
                probabilidad_exito * 100.0,
                self.umbrales.exito_minimo * 100.0
            ));
        } else {
            evaluacion.insert(
                "probabilidad_exito".to_string(),
                json!({
                    "paso": true,
                    "valor": probabilidad_exito,
                    "umbral": self.umbrales.exito_minimo,
                    "tipo": "recuperable"
                }),
            );
            criterios_pasados.push(format!("Éxito: {:.1}%", probabilidad_exito * 100.0));
        }

        // 6. Monte Carlo mínimo: monte_carlo_success_rate < montecarlo_min
        let monte_carlo_success = reporte.monte_carlo_success_rate.unwrap_or(0.0);
        if monte_carlo_success < self.umbrales.montecarlo_min {
            evaluacion.insert(
                "monte_carlo".to_string(),
                json!({
                    "paso": false,
                    "valor": monte_carlo_success,
                    "umbral": self.umbrales.montecarlo_min,
                    "tipo": "recuperable"
                }),
            );
            razones_postergaciones.push(format!(
                "Monte Carlo: {:.1}% simulaciones exitosas < {:.1}%",
                monte_carlo_success * 100.0,
                self.umbrales.montecarlo_min * 100.0
            ));
        } else {
            evaluacion.insert(
                "monte_carlo".to_string(),
                json!({
                    "paso": true,
                    "valor": monte_carlo_success,
                    "umbral": self.umbrales.montecarlo_min,
                    "tipo": "recuperable"
                }),
            );
            criterios_pasados.push(format!(
                "Monte Carlo: {:.1}% éxito",
                monte_carlo_success * 100.0
            ));
        }

        // 7. Puntaje de matriz mínimo: puntaje_matriz < puntaje_min
        let puntaje_matriz = reporte.puntaje_matriz.unwrap_or(0.0);
        if puntaje_matriz < self.umbrales.puntaje_min {
            evaluacion.insert(
                "puntaje_matriz".to_string(),
                json!({
                    "paso": false,
                    "valor": puntaje_matriz,
                    "umbral": self.umbrales.puntaje_min,
                    "tipo": "recuperable"
                }),
            );
            razones_postergaciones.push(format!(
                "Puntaje matriz insuficiente: {:.1} < {:.1}",
                puntaje_matriz, self.umbrales.puntaje_min
            ));
        } else {
            evaluacion.insert(
                "puntaje_matriz".to_string(),
                json!({
                    "paso": true,
                    "valor": puntaje_matriz,
                    "umbral": self.umbrales.puntaje_min,
                    "tipo": "recuperable"
                }),
            );
            criterios_pasados.push(format!("Matriz: {:.1}/100", puntaje_matriz));
        }

        // 8. Costo máximo: costo_implementacion > costo_max
        let costo_implementacion = reporte
            .metadata
            .get("costo_implementacion")
            .and_then(|v| v.as_f64())
            .unwrap_or(1000.0);
        if costo_implementacion > self.umbrales.costo_max {
            evaluacion.insert(
                "costo".to_string(),
                json!({
                    "paso": false,
                    "valor": costo_implementacion,
                    "umbral": self.umbrales.costo_max,
                    "tipo": "recuperable"
                }),
            );
            razones_postergaciones.push(format!(
                "Costo demasiado alto: ${:.0} > ${:.0}",
                costo_implementacion, self.umbrales.costo_max
            ));
        } else {
            evaluacion.insert(
                "costo".to_string(),
                json!({
                    "paso": true,
                    "valor": costo_implementacion,
                    "umbral": self.umbrales.costo_max,
                    "tipo": "recuperable"
                }),
            );
            criterios_pasados.push(format!("Costo: ${:.0}", costo_implementacion));
        }

        // 9. Consenso mínimo: consenso_score < consenso_min
        if validacion.consenso_score < self.umbrales.consenso_min {
            evaluacion.insert(
                "consenso_minimo".to_string(),
                json!({
                    "paso": false,
                    "valor": validacion.consenso_score,
                    "umbral": self.umbrales.consenso_min,
                    "tipo": "recuperable"
                }),
            );
            razones_postergaciones.push(format!(
                "Consenso insuficiente: {:.1}% < {:.1}%",
                validacion.consenso_score, self.umbrales.consenso_min
            ));
        } else {
            evaluacion.insert(
                "consenso_minimo".to_string(),
                json!({
                    "paso": true,
                    "valor": validacion.consenso_score,
                    "umbral": self.umbrales.consenso_min,
                    "tipo": "recuperable"
                }),
            );
            criterios_pasados.push(format!("Consenso: {:.1}%", validacion.consenso_score));
        }

        // 10. Decay mínimo: factor_decay < decay_min
        let factor_decay = validacion.factor_decay.unwrap_or(1.0);
        if factor_decay < self.umbrales.decay_min {
            evaluacion.insert(
                "decay".to_string(),
                json!({
                    "paso": false,
                    "valor": factor_decay,
                    "umbral": self.umbrales.decay_min,
                    "tipo": "recuperable"
                }),
            );
            razones_postergaciones.push(format!(
                "Información desactualizada: decay {:.2} < {:.2}",
                factor_decay, self.umbrales.decay_min
            ));
        } else {
            evaluacion.insert(
                "decay".to_string(),
                json!({
                    "paso": true,
                    "valor": factor_decay,
                    "umbral": self.umbrales.decay_min,
                    "tipo": "recuperable"
                }),
            );
            criterios_pasados.push(format!("Vigencia: {:.0}%", factor_decay * 100.0));
        }

        // ========================================================================
        // CALCULAR PUNTAJE FINAL Y DECISIÓN
        // ========================================================================

        // Calcular puntaje final como promedio ponderado
        let puntaje_final = self.calcular_puntaje_final(
            roi_porcentaje,
            probabilidad_exito,
            monte_carlo_success,
            puntaje_matriz,
            puntaje_etico,
            validacion.consenso_score,
            factor_decay,
        );

        evaluacion.insert(
            "puntaje_final".to_string(),
            json!({
                "valor": puntaje_final,
                "pesos": {
                    "roi": 0.20,
                    "exito": 0.20,
                    "monte_carlo": 0.15,
                    "matriz": 0.15,
                    "etico": 0.15,
                    "consenso": 0.10,
                    "decay": 0.05
                }
            }),
        );

        // Determinar decisión
        let (decision, razon, requiere_revision) = if razones_postergaciones.is_empty() {
            // Todos los umbrales pasaron → EJECUTAR
            let razon_base = if criterios_pasados.is_empty() {
                "Todos los criterios satisfechos".to_string()
            } else {
                format!(
                    "✓ Criterios pasados:\n  • {}",
                    criterios_pasados.join("\n  • ")
                )
            };
            (Decision::EjecutarAhora, razon_base, false)
        } else {
            // Hay postergaciones → PEDIR APROBACIÓN
            let razon = format!(
                "Umbrales insatisfechos (requiere revisión manual):\n  • {}",
                razones_postergaciones.join("\n  • ")
            );
            (Decision::PedirAprobacion, razon, true)
        };

        Ok(ResultadoDecision {
            decision,
            razon,
            puntaje_final,
            requiere_revision_humana: requiere_revision,
            evaluacion_umbrales: serde_json::Value::Object(evaluacion),
        })
    }

    /// Calcular puntaje final como promedio ponderado de los 7 criterios
    ///
    /// Pesos:
    /// - ROI: 20%
    /// - Probabilidad éxito: 20%
    /// - Monte Carlo: 15%
    /// - Puntaje matriz: 15%
    /// - Puntaje ético: 15%
    /// - Consenso: 10%
    /// - Decay: 5%
    fn calcular_puntaje_final(
        &self,
        roi_porcentaje: f64,
        probabilidad_exito: f64,
        monte_carlo_success: f64,
        puntaje_matriz: f64,
        puntaje_etico: f64,
        consenso_score: f64,
        factor_decay: f64,
    ) -> f64 {
        // Normalizar todos los valores a escala 0-100

        // ROI: normalizar de porcentaje a 0-100
        // Suponemos que ROI > 500% es 100, ROI < 0% es 0
        let roi_normalizado = ((roi_porcentaje.min(500.0)) / 500.0 * 100.0).max(0.0);

        // Probabilidad de éxito: ya está 0-1, convertir a 0-100
        let exito_normalizado = probabilidad_exito * 100.0;

        // Monte Carlo: ya está 0-1, convertir a 0-100
        let monte_carlo_normalizado = monte_carlo_success * 100.0;

        // Puntaje matriz: ya está 0-100
        let matriz_normalizado = puntaje_matriz;

        // Puntaje ético: está 0-10, convertir a 0-100
        let etico_normalizado = puntaje_etico * 10.0;

        // Consenso: ya está 0-100
        let consenso_normalizado = consenso_score;

        // Decay: está 0-1, convertir a 0-100
        let decay_normalizado = factor_decay * 100.0;

        // Aplicar pesos
        let puntaje = (roi_normalizado * 0.20
            + exito_normalizado * 0.20
            + monte_carlo_normalizado * 0.15
            + matriz_normalizado * 0.15
            + etico_normalizado * 0.15
            + consenso_normalizado * 0.10
            + decay_normalizado * 0.05)
            .min(100.0)
            .max(0.0);

        // Redondear a 2 decimales
        (puntaje * 100.0).round() / 100.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::Umbrales;
    use chrono::NaiveDate;
    use uuid::Uuid;

    fn crear_umbrales_test() -> Umbrales {
        Umbrales {
            roi_minimo: 200.0,
            exito_minimo: 0.70,
            montecarlo_min: 0.50,
            puntaje_min: 60.0,
            costo_max: 5000.0,
            etico_min: 6.0,
            consenso_min: 70.0,
            decay_min: 0.50,
        }
    }

    fn crear_reporte_test() -> ReporteDecision {
        ReporteDecision {
            id: Uuid::new_v4(),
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
            razon: "".to_string(),
            puntaje_final: None,
            requiere_revision_humana: false,
            metadata: json!({"costo_implementacion": 2000.0}),
            creado_en: Utc::now(),
        }
    }

    fn crear_validacion_test() -> ValidacionCruzada {
        ValidacionCruzada {
            id: Uuid::new_v4(),
            insight_id: Uuid::new_v4(),
            fuentes_confirmatorias: None,
            fuentes_contradictorias: None,
            consenso_score: 80.0,
            fecha_primera_mencion: Some(NaiveDate::from_ymd_opt(2024, 9, 1).unwrap()),
            fecha_ultima_actualizacion: Some(NaiveDate::from_ymd_opt(2024, 9, 2).unwrap()),
            edad_dias: Some(1),
            factor_decay: Some(0.95),
            estado_validacion: "confirmado".to_string(),
            insight_reemplazo_id: None,
            creado_en: Utc::now(),
            actualizado_en: Utc::now(),
        }
    }

    #[test]
    fn test_decision_ejecutar_ahora_todos_criterios_pasan() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let reporte = crear_reporte_test();
        let validacion = crear_validacion_test();

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::EjecutarAhora);
        assert!(!resultado.requiere_revision_humana);
        assert!(resultado.puntaje_final > 0.0);
        assert!(resultado.puntaje_final <= 100.0);
    }

    #[test]
    fn test_decision_posponer_roi_bajo() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let mut reporte = crear_reporte_test();
        reporte.roi_porcentaje = Some(100.0); // Menor que 200.0

        let validacion = crear_validacion_test();

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::PedirAprobacion);
        assert!(resultado.requiere_revision_humana);
        assert!(resultado.razon.contains("ROI insuficiente"));
    }

    #[test]
    fn test_decision_posponer_exito_bajo() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let mut reporte = crear_reporte_test();
        reporte.probabilidad_exito = Some(0.50); // Menor que 0.70

        let validacion = crear_validacion_test();

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::PedirAprobacion);
        assert!(resultado.requiere_revision_humana);
        assert!(resultado
            .razon
            .contains("Probabilidad de éxito insuficiente"));
    }

    #[test]
    fn test_decision_posponer_monte_carlo_bajo() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let mut reporte = crear_reporte_test();
        reporte.monte_carlo_success_rate = Some(0.30); // Menor que 0.50

        let validacion = crear_validacion_test();

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::PedirAprobacion);
        assert!(resultado.razon.contains("Monte Carlo"));
    }

    #[test]
    fn test_decision_posponer_puntaje_matriz_bajo() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let mut reporte = crear_reporte_test();
        reporte.puntaje_matriz = Some(50.0); // Menor que 60.0

        let validacion = crear_validacion_test();

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::PedirAprobacion);
        assert!(resultado.razon.contains("Puntaje matriz insuficiente"));
    }

    #[test]
    fn test_decision_posponer_costo_alto() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let mut reporte = crear_reporte_test();
        reporte.metadata = json!({"costo_implementacion": 6000.0}); // Mayor que 5000.0

        let validacion = crear_validacion_test();

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::PedirAprobacion);
        assert!(resultado.razon.contains("Costo demasiado alto"));
    }

    #[test]
    fn test_decision_posponer_consenso_bajo() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let reporte = crear_reporte_test();
        let mut validacion = crear_validacion_test();
        validacion.consenso_score = 65.0; // Menor que 70.0

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::PedirAprobacion);
        assert!(resultado.razon.contains("Consenso insuficiente"));
    }

    #[test]
    fn test_decision_posponer_decay_bajo() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let reporte = crear_reporte_test();
        let mut validacion = crear_validacion_test();
        validacion.factor_decay = Some(0.30); // Menor que 0.50

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::PedirAprobacion);
        assert!(resultado.razon.contains("desactualizada"));
    }

    #[test]
    fn test_decision_omitir_veto_etico() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let mut reporte = crear_reporte_test();
        reporte.puntaje_etico = Some(4.0); // Menor que 6.0

        let validacion = crear_validacion_test();

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::Omitir);
        assert!(!resultado.requiere_revision_humana);
        assert!(resultado.razon.contains("Veto ético"));
    }

    #[test]
    fn test_decision_omitir_consenso_controversial() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let reporte = crear_reporte_test();
        let mut validacion = crear_validacion_test();
        validacion.consenso_score = 30.0; // Menor que 50.0

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::Omitir);
        assert!(!resultado.requiere_revision_humana);
        assert!(resultado.razon.contains("controversial"));
    }

    #[test]
    fn test_decision_omitir_estado_obsoleto() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let reporte = crear_reporte_test();
        let mut validacion = crear_validacion_test();
        validacion.estado_validacion = "obsoleto".to_string();

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::Omitir);
        assert!(!resultado.requiere_revision_humana);
        assert!(resultado.razon.contains("obsoleto"));
    }

    #[test]
    fn test_decision_omitir_multiples_razones_criticas() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let mut reporte = crear_reporte_test();
        reporte.puntaje_etico = Some(3.0); // Veto ético
        let mut validacion = crear_validacion_test();
        validacion.consenso_score = 40.0; // Controversial

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::Omitir);
        assert!(resultado.razon.contains("Veto ético"));
        assert!(resultado.razon.contains("controversial"));
    }

    #[test]
    fn test_puntaje_final_normalizacion() {
        let motor = MotorDecision::new(crear_umbrales_test());

        // Probar normalización con valores específicos
        let puntaje = motor.calcular_puntaje_final(
            300.0, // ROI = 300% → 60/100
            0.80,  // Éxito = 80% → 80/100
            0.75,  // Monte Carlo = 75% → 75/100
            75.0,  // Matriz = 75/100
            8.0,   // Ético = 8/10 → 80/100
            80.0,  // Consenso = 80/100
            0.95,  // Decay = 95% → 95/100
        );

        // Puntaje = 60*0.20 + 80*0.20 + 75*0.15 + 75*0.15 + 80*0.15 + 80*0.10 + 95*0.05
        //         = 12 + 16 + 11.25 + 11.25 + 12 + 8 + 4.75 = 75.25
        assert!(puntaje > 70.0 && puntaje < 80.0);
        assert!(puntaje <= 100.0);
    }

    #[test]
    fn test_puntaje_final_valores_extremos() {
        let motor = MotorDecision::new(crear_umbrales_test());

        // Todos máximo
        let puntaje_max = motor.calcular_puntaje_final(500.0, 1.0, 1.0, 100.0, 10.0, 100.0, 1.0);
        assert!(puntaje_max == 100.0);

        // Todos mínimo
        let puntaje_min = motor.calcular_puntaje_final(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        assert_eq!(puntaje_min, 0.0);
    }

    #[test]
    fn test_multiples_postergaciones() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let mut reporte = crear_reporte_test();
        reporte.roi_porcentaje = Some(100.0);
        reporte.probabilidad_exito = Some(0.50);
        reporte.puntaje_matriz = Some(50.0);

        let validacion = crear_validacion_test();

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        assert_eq!(resultado.decision, Decision::PedirAprobacion);
        assert!(resultado.requiere_revision_humana);
        // Debería mencionar múltiples razones
        assert!(resultado.razon.contains("ROI") || resultado.razon.contains("Éxito"));
    }

    #[test]
    fn test_evaluacion_umbrales_json_estructura() {
        let motor = MotorDecision::new(crear_umbrales_test());
        let reporte = crear_reporte_test();
        let validacion = crear_validacion_test();

        let resultado = motor.evaluar(&reporte, &validacion).unwrap();

        // Verificar que evaluacion_umbrales es un JSON object válido
        assert!(resultado.evaluacion_umbrales.is_object());

        // Verificar que contiene información de los umbrales clave
        let obj = resultado.evaluacion_umbrales.as_object().unwrap();
        assert!(obj.contains_key("roi"));
        assert!(obj.contains_key("etico"));
        assert!(obj.contains_key("consenso_minimo"));
        assert!(obj.contains_key("puntaje_final"));
    }
}
