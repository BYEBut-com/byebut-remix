//! Modelos de datos que mapean a tablas SQL

use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

// ============================================================================
// Core Models (Database Entities)
// ============================================================================

/// Insight detectado de una fuente de feed
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Insight {
    /// Identificador único UUID
    pub id: Uuid,
    /// Nombre de la fuente (rss, json_api, html_scraping)
    pub fuente: String,
    /// Título del insight extraído del feed
    pub titulo: String,
    /// Resumen o descripción del insight
    pub resumen: String,
    /// URL de la fuente original
    pub url: String,
    /// Categoría del insight (cve, api_change, research, etc)
    pub categoria: String,
    /// Puntaje de relevancia 0-100 basado en keywords
    pub puntaje_relevancia: f64,
    /// Fecha de detección del insight
    pub detectado_en: DateTime<Utc>,
    /// Keywords extraídas de título + resumen
    pub keywords: Vec<String>,
    /// Metadatos JSON (costo, beneficio, github_issue_url, etc)
    pub metadata: serde_json::Value,
    /// Timestamp de creación en base de datos
    pub created_at: DateTime<Utc>,
}

/// Configuración de fuente de feed
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct FuenteFeed {
    /// Identificador único UUID
    pub id: Uuid,
    /// Nombre único de la fuente
    pub nombre: String,
    /// URL de la fuente
    pub url: String,
    /// Tipo de feed (rss, json_api, html_scraping)
    pub tipo_feed: String,
    /// Última fecha de revisión exitosa
    pub ultima_revision: Option<DateTime<Utc>>,
    /// Intervalo en horas entre revisiones
    pub intervalo_horas: i32,
    /// Flag si la fuente está activa
    pub activo: bool,
    /// Timestamp de creación
    pub created_at: DateTime<Utc>,
}

/// Decisión histórica con resultado real
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct DecisionHistorica {
    /// Identificador único UUID
    pub id: Uuid,
    /// ID del insight original relacionado
    pub insight_original_id: Option<Uuid>,
    /// Decisión tomada (ejecutar_ahora, pedir_aprobacion, omitir)
    pub decision_tomada: String,
    /// Resultado real después de implementación
    pub resultado_real: Option<String>,
    /// ROI estimado al momento de la decisión
    pub roi_estimado: Option<f64>,
    /// ROI real después de implementación
    pub roi_real: Option<f64>,
    /// Tiempo estimado de implementación en días
    pub tiempo_estimado_dias: Option<f64>,
    /// Tiempo real de implementación en días
    pub tiempo_real_dias: Option<f64>,
    /// Lección aprendida de la decisión
    pub leccion_aprendida: Option<String>,
    /// Timestamp de creación
    pub creado_en: DateTime<Utc>,
}

/// Reporte completo de decisión con todos los análisis
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ReporteDecision {
    /// Identificador único UUID
    pub id: Uuid,
    /// ID del insight analizado
    pub insight_id: Uuid,

    // ===== Análisis Matemáticos =====
    /// ROI porcentaje calculado por CalculadoraROI
    pub roi_porcentaje: Option<f64>,
    /// Payback period en meses
    pub payback_period_meses: Option<f64>,
    /// Tasa de éxito de simulaciones Monte Carlo (0-1)
    pub monte_carlo_success_rate: Option<f64>,
    /// Percentiles 10, 50, 90 de distribución Monte Carlo
    pub monte_carlo_percentiles: Option<serde_json::Value>,
    /// Probabilidad de éxito calculada por Bayesiano
    pub probabilidad_exito: Option<f64>,
    /// Prior probability en modelo Bayesiano
    pub bayesian_prior: Option<f64>,
    /// Posterior probability en modelo Bayesiano
    pub bayesian_posterior: Option<f64>,
    /// Variable crítica identificada en análisis de sensibilidad
    pub variable_critica: Option<String>,
    /// Curva de sensibilidad para costo: vec de (variacion%, roi_resultante)
    pub sensibilidad_costo: Option<serde_json::Value>,
    /// Curva de sensibilidad para beneficio: vec de (variacion%, roi_resultante)
    pub sensibilidad_beneficio: Option<serde_json::Value>,
    /// Puntaje de matriz de decisión 0-100
    pub puntaje_matriz: Option<f64>,
    /// Criterios individuales de matriz: {viabilidad, roi, riesgo, tiempo, alineacion}
    pub matriz_criterios: Option<serde_json::Value>,
    /// Intervalos de confianza 95%: {roi_ci, exito_ci, tiempo_ci}
    pub intervalos_confianza: Option<serde_json::Value>,

    // ===== Análisis Razonamiento Profundo =====
    /// Top 3 analogías históricas encontradas con similitud
    pub analogias: Option<serde_json::Value>,
    /// Preguntas Socráticas generadas y respondidas
    pub preguntas_socraticas: Option<serde_json::Value>,
    /// Sesgos detectados: recency, confirmation, sunk_cost
    pub sesgos_detectados: Option<serde_json::Value>,
    /// Puntaje de análisis multi-nicho 0-100
    pub puntaje_multinicho: Option<f64>,
    /// 7 dimensiones: {tecnico, negocio, usuario, ops, seguridad, escala, mantenimiento}
    pub dimensiones_nicho: Option<serde_json::Value>,
    /// Métricas temporales: {rmse, bias, num_samples, boost_factor}
    pub precision_temporal: Option<serde_json::Value>,

    // ===== Análisis Ético =====
    /// Puntaje ético 0-10 (6 principios promediados)
    pub puntaje_etico: Option<f64>,
    /// 6 principios éticos: {privacidad, transparencia, equidad, seguridad, sostenibilidad, bienestar}
    pub principios_eticos: Option<serde_json::Value>,
    /// Violaciones éticas detectadas
    pub violaciones_eticas: Option<Vec<String>>,
    /// Advertencias éticas para principios <= 7.0
    pub advertencias_eticas: Option<Vec<String>>,

    // ===== Decisión Final =====
    /// Decisión final: ejecutar_ahora, pedir_aprobacion, omitir
    pub decision: String,
    /// Razón en lenguaje natural explicando la decisión
    pub razon: String,
    /// Puntaje final ponderado 0-100
    pub puntaje_final: Option<f64>,
    /// Flag si requiere revisión humana
    pub requiere_revision_humana: bool,

    /// Metadatos JSON: fuentes_consultadas, inputs_snapshot, trace_log, github_issue_url
    pub metadata: serde_json::Value,
    /// Timestamp de creación del reporte
    pub creado_en: DateTime<Utc>,
}

/// Validación cruzada y obsolescencia de insight
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ValidacionCruzada {
    /// Identificador único UUID
    pub id: Uuid,
    /// ID del insight validado
    pub insight_id: Uuid,
    /// Fuentes que confirmaron el insight: {nombre, url, similitud, fecha}
    pub fuentes_confirmatorias: Option<serde_json::Value>,
    /// Fuentes que contradicen el insight: {nombre, url, similitud, fecha, explicacion}
    pub fuentes_contradictorias: Option<serde_json::Value>,
    /// Consenso score 0-100: (num_confirmatorias / num_validadas) * 100
    pub consenso_score: f64,
    /// Primera fecha de mención del insight en cualquier fuente
    pub fecha_primera_mencion: Option<NaiveDate>,
    /// Última fecha de actualización del insight
    pub fecha_ultima_actualizacion: Option<NaiveDate>,
    /// Edad en días desde primera mención
    pub edad_dias: Option<i32>,
    /// Factor decay exponencial 0-1 basado en edad y categoría
    pub factor_decay: Option<f64>,
    /// Estado: confirmado, controversial, no_validado, desactualizado, obsoleto
    pub estado_validacion: String,
    /// UUID del insight reemplazo si es obsoleto
    pub insight_reemplazo_id: Option<Uuid>,
    /// Timestamp de creación
    pub creado_en: DateTime<Utc>,
    /// Timestamp de última actualización
    pub actualizado_en: DateTime<Utc>,
}

// ============================================================================
// Enums
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum Decision {
    #[serde(rename = "ejecutar_ahora")]
    EjecutarAhora,
    #[serde(rename = "pedir_aprobacion")]
    PedirAprobacion,
    #[serde(rename = "omitir")]
    Omitir,
}

impl Decision {
    pub fn as_str(&self) -> &str {
        match self {
            Decision::EjecutarAhora => "ejecutar_ahora",
            Decision::PedirAprobacion => "pedir_aprobacion",
            Decision::Omitir => "omitir",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum EstadoValidacion {
    #[serde(rename = "confirmado")]
    Confirmado,
    #[serde(rename = "controversial")]
    Controversial,
    #[serde(rename = "no_validado")]
    NoValidado,
    #[serde(rename = "desactualizado")]
    Desactualizado,
    #[serde(rename = "obsoleto")]
    Obsoleto,
}

impl EstadoValidacion {
    pub fn as_str(&self) -> &str {
        match self {
            EstadoValidacion::Confirmado => "confirmado",
            EstadoValidacion::Controversial => "controversial",
            EstadoValidacion::NoValidado => "no_validado",
            EstadoValidacion::Desactualizado => "desactualizado",
            EstadoValidacion::Obsoleto => "obsoleto",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "confirmado" => EstadoValidacion::Confirmado,
            "controversial" => EstadoValidacion::Controversial,
            "no_validado" => EstadoValidacion::NoValidado,
            "desactualizado" => EstadoValidacion::Desactualizado,
            "obsoleto" => EstadoValidacion::Obsoleto,
            _ => EstadoValidacion::NoValidado, // default
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum TipoFeed {
    #[serde(rename = "rss")]
    RSS,
    #[serde(rename = "json_api")]
    JsonAPI,
    #[serde(rename = "html_scraping")]
    HtmlScraping,
}

impl TipoFeed {
    pub fn as_str(&self) -> &str {
        match self {
            TipoFeed::RSS => "rss",
            TipoFeed::JsonAPI => "json_api",
            TipoFeed::HtmlScraping => "html_scraping",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum NivelConfianza {
    #[serde(rename = "bajo")]
    Bajo,
    #[serde(rename = "medio")]
    Medio,
    #[serde(rename = "alto")]
    Alto,
}

impl NivelConfianza {
    pub fn as_str(&self) -> &str {
        match self {
            NivelConfianza::Bajo => "bajo",
            NivelConfianza::Medio => "medio",
            NivelConfianza::Alto => "alto",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum TipoSesgo {
    #[serde(rename = "recency")]
    Recency,
    #[serde(rename = "confirmation")]
    Confirmation,
    #[serde(rename = "sunk_cost")]
    SunkCost,
}

impl TipoSesgo {
    pub fn as_str(&self) -> &str {
        match self {
            TipoSesgo::Recency => "recency",
            TipoSesgo::Confirmation => "confirmation",
            TipoSesgo::SunkCost => "sunk_cost",
        }
    }
}

// ============================================================================
// Analysis Result Structures (No Database Derives)
// ============================================================================

/// Resultado del análisis ROI
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoROI {
    /// Costo de implementación en USD
    pub costo_implementacion: f64,
    /// Beneficio anual estimado en USD
    pub beneficio_anual: f64,
    /// ROI porcentaje calculado
    pub roi_porcentaje: f64,
    /// Payback period en meses
    pub payback_period_meses: f64,
}

/// Resultado del simulador Monte Carlo con 1000 iteraciones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoMonteCarlo {
    /// Número de simulaciones realizadas
    pub num_simulaciones: usize,
    /// Tasa de éxito: porcentaje de simulaciones con ROI > umbral (0-1)
    pub success_rate: f64,
    /// Percentil 10 de la distribución de ROI
    pub percentil_10: f64,
    /// Percentil 50 (mediana) de la distribución de ROI
    pub percentil_50: f64,
    /// Percentil 90 de la distribución de ROI
    pub percentil_90: f64,
    /// Advertencias si success_rate < 0.50
    pub advertencias: Vec<String>,
}

/// Resultado del modelo Bayesiano
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoBayesiano {
    /// Prior probability basada en historial de categoría
    pub prior: f64,
    /// Likelihood basada en relevancia y éxito Monte Carlo
    pub likelihood: f64,
    /// Posterior probability calculada con Bayes theorem
    pub posterior: f64,
    /// Evidence para normalización
    pub evidence: f64,
}

/// Resultado del análisis de sensibilidad
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoSensibilidad {
    /// Variable crítica identificada (costo o beneficio)
    pub variable_critica: String,
    /// Delta máximo de ROI encontrado al variar la variable
    pub delta_roi_max: f64,
    /// Curva de sensibilidad para costo: (variacion_porcentaje, roi_resultante)
    pub sensibilidad_costo: Vec<(f64, f64)>,
    /// Curva de sensibilidad para beneficio: (variacion_porcentaje, roi_resultante)
    pub sensibilidad_beneficio: Vec<(f64, f64)>,
}

/// Resultado de la matriz de decisión
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoMatriz {
    /// Puntaje final de la matriz 0-100
    pub puntaje_matriz: f64,
    /// Criterio viabilidad técnica 0-10
    pub viabilidad_tecnica: f64,
    /// Criterio ROI esperado 0-10
    pub roi_esperado: f64,
    /// Criterio nivel de riesgo 0-10 (invertido)
    pub nivel_riesgo: f64,
    /// Criterio tiempo de implementación 0-10 (invertido)
    pub tiempo_implementacion: f64,
    /// Criterio alineación estratégica 0-10
    pub alineacion_estrategica: f64,
}

/// Resultado de intervalos de confianza 95%
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoIntervalos {
    /// Límite inferior del intervalo de confianza para ROI
    pub roi_ci_inferior: f64,
    /// Límite superior del intervalo de confianza para ROI
    pub roi_ci_superior: f64,
    /// Límite inferior del intervalo de confianza para probabilidad de éxito
    pub exito_ci_inferior: f64,
    /// Límite superior del intervalo de confianza para probabilidad de éxito
    pub exito_ci_superior: f64,
    /// Límite inferior del intervalo de confianza para tiempo
    pub tiempo_ci_inferior: f64,
    /// Límite superior del intervalo de confianza para tiempo
    pub tiempo_ci_superior: f64,
}

/// Analogía histórica encontrada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Analogia {
    /// Título del insight histórico similar
    pub titulo: String,
    /// Similitud coseno 0-1 con el insight actual
    pub similitud: f64,
    /// ROI estimado en la decisión histórica
    pub roi_estimado: Option<f64>,
    /// ROI real después de implementación
    pub roi_real: Option<f64>,
    /// Lección aprendida de la decisión histórica
    pub leccion: Option<String>,
    /// Factor de ajuste aplicado a estimación actual (penalty si roi_real fue pessimista)
    pub factor_ajuste: f64,
}

/// Pregunta Socrática generada y respondida
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreguntaSocratica {
    /// Pregunta crítica generada
    pub pregunta: String,
    /// Respuesta auto-generada usando heurísticas
    pub respuesta: String,
    /// Nivel de confianza de la respuesta
    pub nivel_confianza: NivelConfianza,
}

/// Sesgo detectado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Sesgo {
    /// Tipo de sesgo: recency, confirmation, sunk_cost
    pub tipo: TipoSesgo,
    /// Descripción del sesgo detectado
    pub descripcion: String,
    /// Penalty aplicado a puntaje final si detectado
    pub penalty: f64,
}

/// Resultado del análisis ético
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoEtico {
    /// Puntaje ético final 0-10 (promedio de 6 principios)
    pub puntaje_etico: f64,
    /// Puntuación privacidad de datos 0-10
    pub privacidad_datos: f64,
    /// Puntuación transparencia algorítmica 0-10
    pub transparencia_algoritmica: f64,
    /// Puntuación equidad de acceso 0-10
    pub equidad_acceso: f64,
    /// Puntuación seguridad de usuarios 0-10
    pub seguridad_usuarios: f64,
    /// Puntuación sostenibilidad ambiental 0-10
    pub sostenibilidad_ambiental: f64,
    /// Puntuación bienestar digital 0-10
    pub bienestar_digital: f64,
    /// Violaciones éticas detectadas
    pub violaciones: Vec<String>,
    /// Advertencias para principios <= 7.0
    pub advertencias: Vec<String>,
    /// Flag si hay veto (puntaje_etico < umbral mínimo)
    pub veto: bool,
}

/// Fuente utilizada en validación cruzada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FuenteValidacion {
    /// Nombre de la fuente
    pub nombre: String,
    /// URL de la fuente
    pub url: String,
    /// Similitud coseno TF-IDF 0-1 con el insight original
    pub similitud: f64,
    /// Fecha de publicación en la fuente
    pub fecha_publicacion: NaiveDate,
    /// Explicación si hay contradicción
    pub explicacion_contradiccion: Option<String>,
}
