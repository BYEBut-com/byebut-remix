use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

use crate::api::AppState;

/// Representa un punto de datos de una serie de indicadores económicos.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndicatorPoint {
    /// Fecha del punto de datos en formato YYYY-MM-DD.
    pub date: String,
    /// Valor numérico del indicador.
    pub value: f64,
}

/// Representa una serie temporal de un indicador económico.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndicatorSeries {
    /// Identificador único del indicador.
    pub id: String,
    /// Nombre legible del indicador.
    pub name: String,
    /// Unidad de medida (ej.: "USD", "%", "UYU").
    pub unit: String,
    /// Lista de puntos de datos en orden cronológico.
    pub data: Vec<IndicatorPoint>,
}

/// Parámetros de consulta para obtener series de indicadores.
#[derive(Debug, Deserialize)]
pub struct FetchSeriesQuery {
    /// Filtro opcional por IDs de indicadores (separados por coma).
    pub ids: Option<String>,
    /// Fecha de inicio opcional en formato YYYY-MM-DD.
    pub start_date: Option<String>,
    /// Fecha de fin opcional en formato YYYY-MM-DD.
    pub end_date: Option<String>,
}

/// Tipos de error para operaciones con indicadores.
#[derive(Debug, thiserror::Error)]
pub enum IndicatorError {
    #[error("Error al obtener datos de la fuente: {0}")]
    FetchError(String),
    #[error("Error al parsear datos: {0}")]
    ParseError(String),
    #[error("Parámetros de consulta inválidos: {0}")]
    InvalidQuery(String),
}

/// Obtiene la serie más reciente de indicadores económicos de Uruguay.
///
/// # Parámetros
/// * `state` - Estado de la aplicación que contiene configuración y clientes.
/// * `query` - Parámetros de consulta para filtrar los datos.
///
/// # Retorno
/// Respuesta JSON con la lista de series de indicadores o un error.
pub async fn fetch_latest_series(
    State(_state): State<AppState>,
    Query(query): Query<FetchSeriesQuery>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    // Parsear filtro de IDs si se proporciona
    let ids: Vec<String> = query
        .ids
        .as_ref()
        .map(|s| s.split(',').map(|id| id.trim().to_string()).collect())
        .unwrap_or_default();

    // En una implementación real, se llamaría a la API de BCU/UYU.
    // Por ahora, devolvemos datos simulados para demostrar la estructura.
    let mock_data = get_mock_series();

    // Filtrar por IDs si se indicó
    let filtered: Vec<IndicatorSeries> = if ids.is_empty() {
        mock_data
    } else {
        mock_data
            .into_iter()
            .filter(|s| ids.contains(&s.id))
            .collect()
    };

    // Aplicar filtrado por rango de fechas si se indicó
    let final_data: Vec<IndicatorSeries> = filtered
        .into_iter()
        .map(|mut series| {
            if let Some(start) = &query.start_date {
                series.data.retain(|p| p.date >= *start);
            }
            if let Some(end) = &query.end_date {
                series.data.retain(|p| p.date <= *end);
            }
            series
        })
        .collect();

    Ok(Json(final_data))
}

/// Parsea los datos de series más recientes a partir de una respuesta cruda.
///
/// # Parámetros
/// * `raw_data` - Cadena JSON cruda obtenida de la API.
///
/// # Retorno
/// Vector de `IndicatorSeries` o un error.
pub fn parse_latest_series(raw_data: &str) -> Result<Vec<IndicatorSeries>, IndicatorError> {
    serde_json::from_str(raw_data).map_err(|e| IndicatorError::ParseError(e.to_string()))
}

/// Parsea tipos de cambio a partir de una respuesta cruda.
///
/// # Parámetros
/// * `raw_data` - Cadena JSON cruda obtenida de la API.
///
/// # Retorno
/// Mapa de pares de monedas a sus tipos de cambio o un error.
pub fn parse_rates(raw_data: &str) -> Result<HashMap<String, f64>, IndicatorError> {
    serde_json::from_str(raw_data).map_err(|e| IndicatorError::ParseError(e.to_string()))
}

/// Genera datos simulados para pruebas y desarrollo.
fn get_mock_series() -> Vec<IndicatorSeries> {
    vec![
        IndicatorSeries {
            id: "USD_UYU".to_string(),
            name: "Dólar Comercial".to_string(),
            unit: "UYU".to_string(),
            data: vec![
                IndicatorPoint {
                    date: "2023-10-01".to_string(),
                    value: 38.5,
                },
                IndicatorPoint {
                    date: "2023-10-02".to_string(),
                    value: 38.6,
                },
            ],
        },
        IndicatorSeries {
            id: "INFLATION".to_string(),
            name: "Inflación Mensual".to_string(),
            unit: "%".to_string(),
            data: vec![IndicatorPoint {
                date: "2023-09-01".to_string(),
                value: 0.8,
            }],
        },
    ]
}