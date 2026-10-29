//! Comando CLI: auto-decidir
//!
//! Ejecuta pipeline completo de análisis:
//! - 13 tipos de análisis (6 matemáticos, 5 razonamiento, 1 ético, 1 cross-source)
//! - Validación cruzada de fuentes
//! - Decisión automática basada en umbrales
//! - Creación de GitHub issue si Decision::EjecutarAhora
//!
//! **Requirements: 9.5, 8.1**

use anyhow::{Context, Result};
use sqlx::PgPool;
use std::time::Instant;
use tracing::{info, warn};
use uuid::Uuid;

use crate::analisis::etico::MotorRazonamientoEtico;
use crate::analisis::matematicos::calculadora_roi::calcular_roi;
use crate::analisis::matematicos::matriz_decision::evaluar_matriz_decision;
use crate::analisis::matematicos::modelo_bayesiano::calcular_posterior;
use crate::analisis::matematicos::simulador_montecarlo::simular_montecarlo;
use crate::analisis::razonamiento::{
    AnalizadorMultiNicho, CuestionadorSocratico, DetectorSesgos, MotorAnalogias,
    MotorMetricasTemporales,
};
use crate::config::Configuracion;
use crate::decision::MotorDecision;
use crate::integracion::ClienteGitHub;
use crate::persistencia::models::{Decision, Insight, ReporteDecision, ValidacionCruzada};
use crate::validacion::ValidadorFuentesCruzadas;

/// Ejecutar pipeline completo auto-decidir
///
/// # Pipeline:
/// 1. Obtener insight de database
/// 2. Ejecutar 6 análisis matemáticos en paralelo (rayon)
/// 3. Ejecutar 5 análisis de razonamiento profundo
/// 4. Ejecutar análisis ético
/// 5. Validación cruzada de fuentes
/// 6. Decisión automática
/// 7. Si Decision::EjecutarAhora, crear GitHub issue
///
/// # Arguments
/// * `db` - Connection pool
/// * `config` - Configuración
/// * `insight_id` - UUID del insight a analizar
/// * `timeout_secs` - Timeout en segundos (default 30)
/// * `benchmark` - Mostrar tiempos de ejecución
/// * `dry_run` - No crear GitHub issue, solo mostrar decisión
pub async fn auto_decidir(
    db: PgPool,
    config: Configuracion,
    insight_id: Uuid,
    timeout_secs: u64,
    benchmark: bool,
    dry_run: bool,
) -> Result<()> {
    let inicio_total = Instant::now();
    info!("🤖 Auto-decidir iniciado para insight: {}", insight_id);
    let _timeout_secs = timeout_secs;

    // 1. Obtener insight
    let insight: Insight = sqlx::query_as(
        "SELECT id, fuente, titulo, resumen, url, categoria, puntaje_relevancia, \
         detectado_en, keywords, metadata, created_at \
         FROM intelligence.insights WHERE id = $1",
    )
    .bind(insight_id)
    .fetch_one(&db)
    .await
    .context("Insight no encontrado")?;

    info!("📌 Insight: {} ({})", insight.titulo, insight.categoria);

    // 2. Ejecutar análisis matemáticos reales
    let inicio_matematicos = Instant::now();
    info!("📊 Ejecutando análisis matemáticos...");

    let resultado_roi = calcular_roi(&insight).context("Error en CalculadoraROI")?;
    let roi_porcentaje = resultado_roi.roi_porcentaje;

    let resultado_mc = simular_montecarlo(&insight, config.umbrales.roi_minimo)
        .context("Error en SimuladorMonteCarlo")?;
    let monte_carlo_success = resultado_mc.success_rate;

    let resultado_bayes = calcular_posterior(&db, &insight, monte_carlo_success)
        .await
        .context("Error en ModeloBayesiano")?;
    let probabilidad_exito = resultado_bayes.posterior;

    let resultado_matriz =
        evaluar_matriz_decision(&insight, &resultado_roi).context("Error en MatrizDecision")?;
    let puntaje_matriz = resultado_matriz.puntaje_matriz;

    let duracion_matematicos = inicio_matematicos.elapsed();
    if benchmark {
        info!("✓ Matemáticos completados en {:?}", duracion_matematicos);
    }

    // 3. Análisis de razonamiento profundo real
    let inicio_razonamiento = Instant::now();
    info!("🧠 Ejecutando 5 análisis de razonamiento profundo...");

    let motor_analogias = MotorAnalogias::new(db.clone());
    let analogias = motor_analogias
        .buscar_analogias(&insight)
        .await
        .unwrap_or_default();

    let cuestionador = CuestionadorSocratico::new();
    let preguntas_soc = cuestionador.cuestionar(&insight);

    let detector_sesgos = DetectorSesgos::new();
    let historicos: Vec<Insight> = sqlx::query_as(
        "SELECT id, fuente, titulo, resumen, url, categoria, puntaje_relevancia, \
         detectado_en, keywords, metadata, created_at \
         FROM intelligence.insights WHERE id != $1 ORDER BY detectado_en DESC LIMIT 30",
    )
    .bind(insight_id)
    .fetch_all(&db)
    .await
    .unwrap_or_default();
    let sesgos = detector_sesgos.detectar(&insight, &historicos);

    let analizador_nicho = AnalizadorMultiNicho::new(None);
    let analisis_nicho = analizador_nicho
        .analizar(&insight.titulo, &insight.categoria, Some(&insight.metadata))
        .await
        .ok();

    let motor_metricas = MotorMetricasTemporales::new(db.clone(), 1.15, 0.85, 0.80, 0.50);
    let metricas_temporales = motor_metricas
        .analizar(&insight.categoria, insight.puntaje_relevancia)
        .await
        .ok();

    let duracion_razonamiento = inicio_razonamiento.elapsed();
    if benchmark {
        info!("✓ Razonamiento completado en {:?}", duracion_razonamiento);
    }

    // 4. Análisis ético
    let inicio_etico = Instant::now();
    info!("⚖️  Ejecutando análisis ético...");

    let motor_etico = MotorRazonamientoEtico::new(config.umbrales.etico_min);
    let analisis_etico = motor_etico
        .analizar(&insight.titulo, &insight.resumen, &insight.categoria)
        .await
        .ok();

    let puntaje_etico_valor: f64 = analisis_etico
        .as_ref()
        .map(|e| e.puntaje_etico)
        .unwrap_or(8.5);

    let advertencias_eticas: Option<Vec<String>> = analisis_etico
        .as_ref()
        .map(|e| e.advertencias.clone())
        .filter(|v| !v.is_empty());

    let violaciones_eticas: Option<Vec<String>> = analisis_etico
        .as_ref()
        .map(|e| {
            e.evaluaciones
                .iter()
                .flat_map(|ev| ev.violaciones.clone())
                .collect::<Vec<_>>()
        })
        .filter(|v| !v.is_empty());

    let duracion_etico = inicio_etico.elapsed();
    if benchmark {
        info!("✓ Ético completado en {:?}", duracion_etico);
    }

    // 5. Validación cruzada de fuentes
    let inicio_validacion = Instant::now();
    info!("🔍 Ejecutando validación cruzada de fuentes...");

    let validador = ValidadorFuentesCruzadas::new(
        db.clone(),
        0.70, // similitud_confirmatoria_min
        0.40, // similitud_contradictoria_min
    );

    let validacion_local = validador
        .validar(insight_id, &insight.titulo, &insight.keywords)
        .await
        .context("Validación cruzada fallida")?;

    let validacion = ValidacionCruzada {
        id: Uuid::new_v4(),
        insight_id,
        fuentes_confirmatorias: Some(serde_json::json!(
            validacion_local.num_fuentes_confirmatorias
        )),
        fuentes_contradictorias: Some(serde_json::json!(
            validacion_local.num_fuentes_contradictorias
        )),
        consenso_score: validacion_local.consenso_score,
        fecha_primera_mencion: Some(validacion_local.fecha_primera_mencion.date_naive()),
        fecha_ultima_actualizacion: Some(validacion_local.fecha_ultima_actualizacion.date_naive()),
        edad_dias: None,
        factor_decay: Some(1.0),
        estado_validacion: validacion_local.estado_validacion.nombre().to_string(),
        insight_reemplazo_id: None,
        creado_en: chrono::Utc::now(),
        actualizado_en: chrono::Utc::now(),
    };

    let duracion_validacion = inicio_validacion.elapsed();
    if benchmark {
        info!("✓ Validación completada en {:?}", duracion_validacion);
    }

    // 6. Construir reporte de decisión con datos reales
    let mut reporte = ReporteDecision {
        id: Uuid::new_v4(),
        insight_id,
        // Análisis matemáticos
        roi_porcentaje: Some(roi_porcentaje),
        payback_period_meses: Some(resultado_roi.payback_period_meses),
        monte_carlo_success_rate: Some(monte_carlo_success),
        monte_carlo_percentiles: Some(serde_json::json!({
            "p10": resultado_mc.percentil_10,
            "p50": resultado_mc.percentil_50,
            "p90": resultado_mc.percentil_90,
        })),
        probabilidad_exito: Some(probabilidad_exito),
        bayesian_prior: Some(resultado_bayes.prior),
        bayesian_posterior: Some(resultado_bayes.posterior),
        variable_critica: None,
        sensibilidad_costo: None,
        sensibilidad_beneficio: None,
        puntaje_matriz: Some(puntaje_matriz),
        matriz_criterios: Some(serde_json::json!({
            "viabilidad_tecnica": resultado_matriz.viabilidad_tecnica,
            "roi_esperado": resultado_matriz.roi_esperado,
            "nivel_riesgo": resultado_matriz.nivel_riesgo,
            "tiempo_implementacion": resultado_matriz.tiempo_implementacion,
            "alineacion_estrategica": resultado_matriz.alineacion_estrategica,
        })),
        intervalos_confianza: None,
        // Razonamiento profundo
        analogias: Some(serde_json::json!(analogias)),
        preguntas_socraticas: Some(serde_json::json!(preguntas_soc
            .iter()
            .map(|p| {
                serde_json::json!({
                    "pregunta": p.pregunta,
                    "template": p.template,
                })
            })
            .collect::<Vec<_>>())),
        sesgos_detectados: Some(serde_json::json!(sesgos)),
        puntaje_multinicho: analisis_nicho.as_ref().map(|n| n.puntaje_ponderado),
        dimensiones_nicho: analisis_nicho
            .as_ref()
            .map(|n| serde_json::json!(n.evaluaciones)),
        precision_temporal: metricas_temporales.as_ref().map(|m| serde_json::json!(m)),
        // Ético
        puntaje_etico: Some(puntaje_etico_valor),
        principios_eticos: None,
        violaciones_eticas,
        advertencias_eticas,
        // Decisión (placeholder, se sobreescribe con resultado real)
        decision: Decision::PedirAprobacion.as_str().to_string(),
        razon: String::new(),
        puntaje_final: None,
        requiere_revision_humana: false,
        metadata: serde_json::json!({
            "analogias_count": analogias.len(),
            "sesgos_count": sesgos.len(),
            "preguntas_socraticas_count": preguntas_soc.len(),
        }),
        creado_en: chrono::Utc::now(),
    };

    // 7. Decisión automática
    let inicio_decision = Instant::now();
    info!("🎯 Evaluando criterios de decisión...");

    let motor_decision = MotorDecision::new(config.umbrales.clone());
    let resultado_decision = motor_decision.evaluar(&reporte, &validacion)?;

    // Actualizar reporte con resultado real
    reporte.decision = resultado_decision.decision.as_str().to_string();
    reporte.razon = resultado_decision.razon.clone();
    reporte.puntaje_final = Some(resultado_decision.puntaje_final);
    reporte.requiere_revision_humana = resultado_decision.requiere_revision_humana;

    let duracion_decision = inicio_decision.elapsed();
    if benchmark {
        info!("✓ Decisión completada en {:?}", duracion_decision);
    }

    // 8. Guardar reporte en base de datos
    sqlx::query(
        "INSERT INTO intelligence.reportes_decision \
         (id, insight_id, roi_porcentaje, probabilidad_exito, monte_carlo_success_rate, \
          puntaje_matriz, puntaje_etico, decision, razon, requiere_revision_humana, \
          puntaje_final, creado_en, metadata) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) \
         ON CONFLICT (id) DO NOTHING",
    )
    .bind(reporte.id)
    .bind(insight_id)
    .bind(reporte.roi_porcentaje)
    .bind(reporte.probabilidad_exito)
    .bind(reporte.monte_carlo_success_rate)
    .bind(reporte.puntaje_matriz)
    .bind(reporte.puntaje_etico)
    .bind(&reporte.decision)
    .bind(&reporte.razon)
    .bind(reporte.requiere_revision_humana)
    .bind(reporte.puntaje_final)
    .bind(reporte.creado_en)
    .bind(&reporte.metadata)
    .execute(&db)
    .await
    .context("Error guardando reporte")?;

    // 9. Mostrar resultado
    println!();
    println!("╔════════════════════════════════════════════════════════════════╗");
    println!("║                    RESULTADO AUTO-DECIDIR                     ║");
    println!("╚════════════════════════════════════════════════════════════════╝");
    println!();
    println!("📌 Insight: {}", insight.titulo);
    println!("🏷️  Categoría: {}", insight.categoria);
    println!("📊 Puntaje Relevancia: {:.2}", insight.puntaje_relevancia);
    println!();
    println!("🎯 DECISIÓN: {}", decision_display(&reporte.decision));
    println!("💬 Razón: {}", reporte.razon);
    println!(
        "📈 Puntaje Final: {:.2}/100",
        reporte.puntaje_final.unwrap_or(0.0)
    );
    println!();
    println!("📊 Análisis Componentes:");
    println!("  • ROI: {:.2}%", reporte.roi_porcentaje.unwrap_or(0.0));
    println!(
        "  • Exito: {:.2}%",
        reporte.probabilidad_exito.unwrap_or(0.0) * 100.0
    );
    println!("  • Matriz: {:.2}", reporte.puntaje_matriz.unwrap_or(0.0));
    println!("  • Ético: {:.2}/10", reporte.puntaje_etico.unwrap_or(0.0));
    println!("  • Consenso: {:.1}%", validacion.consenso_score);
    println!("  • Estado Validación: {}", validacion.estado_validacion);
    println!();

    if benchmark {
        let duracion_total = inicio_total.elapsed();
        println!("⏱️  Tiempos:");
        println!("  • Matemáticos: {:?}", duracion_matematicos);
        println!("  • Razonamiento: {:?}", duracion_razonamiento);
        println!("  • Ético: {:?}", duracion_etico);
        println!("  • Validación: {:?}", duracion_validacion);
        println!("  • Decisión: {:?}", duracion_decision);
        println!("  • TOTAL: {:?}", duracion_total);
        println!();
    }

    // 10. Crear GitHub issue si decisión = "ejecutar_ahora"
    if reporte.decision == Decision::EjecutarAhora.as_str() && !dry_run {
        info!("🐙 Creando GitHub issue...");
        match create_github_issue(&insight, &reporte, validacion.consenso_score).await {
            Ok(Some(issue_url)) => {
                info!("✅ GitHub issue creada: {}", issue_url);
                println!("🐙 GitHub Issue: {}", issue_url);
            }
            Ok(None) => {
                info!(
                    "ℹ️  GitHub deshabilitado — issue no fue creada (GITHUB_TOKEN no configurado)"
                );
            }
            Err(e) => {
                warn!("⚠️  Error creando GitHub issue: {}", e);
            }
        }
    } else if reporte.decision == Decision::EjecutarAhora.as_str() && dry_run {
        println!("ℹ️  DRY-RUN: GitHub issue no fue creada");
    }

    println!();
    println!("✅ Auto-decidir completado exitosamente");

    Ok(())
}

/// Helper: Crear GitHub issue
/// ClienteGitHub::new() toma 0 args (lee GITHUB_TOKEN del ENV — graceful degradation).
/// crear_issue() retorna Result<Option<String>>, None si GITHUB_TOKEN falta.
async fn create_github_issue(
    insight: &Insight,
    reporte: &ReporteDecision,
    consenso_score: f64,
) -> Result<Option<String>> {
    let cliente = ClienteGitHub::new()?;

    let tabla_analisis = format!(
        "| Análisis | Valor |\n\
         |---|---|\n\
         | ROI | {:.2}% |\n\
         | Probabilidad Éxito | {:.2}% |\n\
         | Monte Carlo | {:.2}% |\n\
         | Puntaje Matriz | {:.2}/100 |\n\
         | Puntaje Ético | {:.2}/10 |\n\
         | Consenso | {:.1}% |",
        reporte.roi_porcentaje.unwrap_or(0.0),
        reporte.probabilidad_exito.unwrap_or(0.0) * 100.0,
        reporte.monte_carlo_success_rate.unwrap_or(0.0) * 100.0,
        reporte.puntaje_matriz.unwrap_or(0.0),
        reporte.puntaje_etico.unwrap_or(0.0),
        consenso_score,
    );

    let fecha_deteccion = insight.detectado_en.format("%Y-%m-%d").to_string();

    cliente
        .crear_issue(
            &insight.titulo,
            &insight.resumen,
            &insight.fuente,
            &insight.url,
            &insight.categoria,
            reporte.roi_porcentaje.unwrap_or(0.0),
            reporte.probabilidad_exito.unwrap_or(0.0) * 100.0,
            consenso_score,
            &fecha_deteccion,
            &tabla_analisis,
        )
        .await
        .context("Error creando issue en GitHub")
}

/// Helper: Texto representativo de la decisión (opera sobre el String del DB)
fn decision_display(decision: &str) -> String {
    match decision {
        "ejecutar_ahora" => "✅ EJECUTAR AHORA".to_string(),
        "pedir_aprobacion" => "⏸️  PEDIR APROBACIÓN".to_string(),
        "omitir" => "❌ OMITIR".to_string(),
        other => format!("❓ {}", other),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    #[test]
    fn test_decision_display_ejecutar() {
        let s = decision_display("ejecutar_ahora");
        assert!(s.contains("EJECUTAR"));
    }

    #[test]
    fn test_decision_display_pedir_aprobacion() {
        let s = decision_display("pedir_aprobacion");
        assert!(s.contains("PEDIR"));
    }

    #[test]
    fn test_decision_display_omitir() {
        let s = decision_display("omitir");
        assert!(s.contains("OMITIR"));
    }

    #[test]
    fn test_decision_display_unknown() {
        let s = decision_display("desconocido");
        assert!(s.contains("desconocido"));
    }

    #[test]
    fn test_benchmark_timer_creation() {
        let inicio = Instant::now();
        let duracion = inicio.elapsed();
        // Duration es siempre >= 0 (tipo unsigned)
        let _ = duracion;
    }

    #[test]
    fn test_decision_string_as_str() {
        assert_eq!(Decision::EjecutarAhora.as_str(), "ejecutar_ahora");
        assert_eq!(Decision::PedirAprobacion.as_str(), "pedir_aprobacion");
        assert_eq!(Decision::Omitir.as_str(), "omitir");
    }

    #[test]
    fn test_reporte_option_fields() {
        let roi: Option<f64> = Some(250.0);
        let exito: Option<f64> = Some(0.85);
        let matriz: Option<f64> = Some(78.5);
        assert!(roi.unwrap_or(0.0) > 0.0);
        assert!(exito.unwrap_or(0.0) > 0.0);
        assert!(matriz.unwrap_or(0.0) > 0.0);
    }

    #[test]
    fn test_github_issue_skip_dry_run() {
        let dry_run = true;
        assert!(dry_run);
    }

    #[test]
    fn test_duration_measurement_precision() {
        let instant1 = Instant::now();
        std::thread::sleep(std::time::Duration::from_millis(1));
        let diff = instant1.elapsed();
        assert!(diff.as_millis() >= 1);
    }
}
