//! Endpoint que agrega indicadores económicos de Uruguay.
//!
//! Este módulo expone un handler async compatible con **Axum** que
//! combina los datos de varios oráculos y los devuelve en un JSON con
//! la siguiente estructura:
//!
//! ```json
//! {
//!   "generated_at": "2023-01-01T12:00:00Z",
//!   "sources": [
//!     {
//!       "oracle": "uy_ine_inflation",
//!       "series": {
//!         "inflation_rate": {
//!           "value": 7.5,
//!           "date": "2023-01-01",
//!           "last_updated": "2023-01-01T10:00:00Z"
//!         }
//!       }
//!     }
//!   ]
//! }
//! ```
//!
//! La respuesta se cachea en memoria durante **15 minutos** para evitar
//! llamadas repetidas a los oráculos externos.

use axum::{
    extract::State,
    response::{IntoResponse, Json},
    http::StatusCode,
};
use chrono::{DateTime, Utc};
use once_cell::sync::Lazy;
use serde::Serialize;
use std::{
    collections::HashMap,
    sync::RwLock,
    time::{Duration, Instant},
};

/// TTL del caché: 15 minutos.
const CACHE_TTL: Duration = Duration::from_secs(15 * 60);

/// Representa el valor de una serie temporal.
#[derive(Debug, Serialize, Clone)]
pub struct SeriesData {
    pub value: f64,
    pub date: String,
    pub last_updated: String,
}

/// Un origen de datos (oracle) con sus series.
#[derive(Debug, Serialize, Clone)]
pub struct Source {
    pub oracle: String,
    pub series: HashMap<String, SeriesData>,
}

/// Estructura completa de la respuesta del endpoint.
#[derive(Debug, Serialize, Clone)]
pub struct IndicatorsResponse {
    pub generated_at: DateTime<Utc>,
    pub sources: Vec<Source>,
}

/// Entrada del caché en memoria.
struct CacheEntry {
    data: IndicatorsResponse,
    fetched_at: Instant,
}

/// Caché global protegido por `RwLock`.
static CACHE: Lazy<RwLock<Option<CacheEntry>>> = Lazy::new(|| RwLock::new(None));

/// Error de aplicación genérico.
#[derive(Debug)]
enum AppError {
    FetchError(String),
    Internal(String),
}

impl IntoResponse for AppError {
    fn into_response(self) -> axum::response::Response {
        let (status, body) = match self {
            AppError::FetchError(msg) => (StatusCode::BAD_GATEWAY, msg),
            AppError::Internal(msg) => (StatusCode::INTERNAL_SERVER_ERROR, msg),
        };
        (status, Json(serde_json::json!({ "error": body }))).into_response()
    }
}

/// Handler del endpoint `/api/v1/uy/indicators`.
///
/// Se inyecta el estado de la aplicación (en caso de que sea necesario
/// en el futuro) y se devuelve un `Result` que Axum convierte en la
/// respuesta HTTP correspondiente.
pub async fn uy_indicators_handler(
    State(_): State<()>,
) -> Result<impl IntoResponse, AppError> {
    // 1️⃣ Intentar leer del caché.
    {
        let cache_guard = CACHE.read().unwrap();
        if let Some(entry) = &*cache_guard {
            if entry.fetched_at.elapsed() < CACHE_TTL {
                // Cache válido → devolver datos cacheados.
                let resp = Json(entry.data.clone());
                return Ok((StatusCode::OK, resp));
            }
        }
    }

    // 2️⃣ Cache inválida o inexistente → obtener datos frescos.
    let fresh_data = fetch_all_sources().await?;

    // 3️⃣ Guardar en caché.
    {
        let mut cache_guard = CACHE.write().unwrap();
        *cache_guard = Some(CacheEntry {
            data: fresh_data.clone(),
            fetched_at: Instant::now(),
        });
    }

    // 4️⃣ Devolver respuesta.
    Ok((StatusCode::OK, Json(fresh_data)))
}

/// Obtiene los datos de todos los oráculos y los agrupa en la estructura
/// `IndicatorsResponse`.
async fn fetch_all_sources() -> Result<IndicatorsResponse, AppError> {
    // Cada módulo debe exponer una función `fetch` que devuelva un
    // `HashMap<String, SeriesData>`. Aquí simulamos la llamada.
    let inflation = uy_ine_inflation::fetch()
        .await
        .map_err(|e| AppError::FetchError(format!("inflation: {}", e)))?;
    let labor = uy_ine_labor::fetch()
        .await
        .map_err(|e| AppError::FetchError(format!("labor: {}", e)))?;
    let tpm = uy_bcu_tpm::fetch()
        .await
        .map_err(|e| AppError::FetchError(format!("tpm: {}", e)))?;
    let gdp = uy_bcu_gdp::fetch()
        .await
        .map_err(|e| AppError::FetchError(format!("gdp: {}", e)))?;
    let fx = uy_bcu_fx::fetch()
        .await
        .map_err(|e| AppError::FetchError(format!("fx: {}", e)))?;

    let sources = vec![
        Source {
            oracle: "uy_ine_inflation".into(),
            series: inflation,
        },
        Source {
            oracle: "uy_ine_labor".into(),
            series: labor,
        },
        Source {
            oracle: "uy_bcu_tpm".into(),
            series: tpm,
        },
        Source {
            oracle: "uy_bcu_gdp".into(),
            series: gdp,
        },
        Source {
            oracle: "uy_bcu_fx".into(),
            series: fx,
        },
    ];

    Ok(IndicatorsResponse {
        generated_at: Utc::now(),
        sources,
    })
}

// -----------------------------------------------------------------------------
// Módulos simulados de los oráculos.
// En la base real estos módulos existirán y proveerán la función `fetch`.
// Aquí se provee una implementación mínima para que el código compile.
// -----------------------------------------------------------------------------
mod uy_ine_inflation {
    use super::{SeriesData};
    use std::collections::HashMap;

    pub async fn fetch() -> Result<HashMap<String, SeriesData>, &'static str> {
        let mut map = HashMap::new();
        map.insert(
            "inflation_rate".into(),
            SeriesData {
                value: 7.5,
                date: "2023-01-01".into(),
                last_updated: "2023-01-01T10:00:00Z".into(),
            },
        );
        Ok(map)
    }
}
mod uy_ine_labor {
    use super::{SeriesData};
    use std::collections::HashMap;

    pub async fn fetch() -> Result<HashMap<String, SeriesData>, &'static str> {
        let mut map = HashMap::new();
        map.insert(
            "unemployment_rate".into(),
            SeriesData {
                value: 8.2,
                date: "2023-01-01".into(),
                last_updated: "2023-01-01T09:30:00Z".into(),
            },
        );
        Ok(map)
    }
}
mod uy_bcu_tpm {
    use super::{SeriesData};
    use std::collections::HashMap;

    pub async fn fetch() -> Result<HashMap<String, SeriesData>, &'static str> {
        let mut map = HashMap::new();
        map.insert(
            "tpm".into(),
            SeriesData {
                value: 6.75,
                date: "2023-01-01".into(),
                last_updated: "2023-01-01T08:45:00Z".into(),
            },
        );
        Ok(map)
    }
}
mod uy_bcu_gdp {
    use super::{SeriesData};
    use std::collections::HashMap;

    pub async fn fetch() -> Result<HashMap<String, SeriesData>, &'static str> {
        let mut map = HashMap::new();
        map.insert(
            "gdp_growth".into(),
            SeriesData {
                value: 2.1,
                date: "2023-01-01".into(),
                last_updated: "2023-01-01T07:20:00Z".into(),
            },
        );
        Ok(map)
    }
}
mod uy_bcu_fx {
    use super::{SeriesData};
    use std::collections::HashMap;

    pub async fn fetch() -> Result<HashMap<String, SeriesData>, &'static str> {
        let mut map = HashMap::new();
        map.insert(
            "usd_uyu".into(),
            SeriesData {
                value: 38.5,
                date: "2023-01-01".into(),
                last_updated: "2023-01-01T06:55:00Z".into(),
            },
        );
        Ok(map)
    }
}