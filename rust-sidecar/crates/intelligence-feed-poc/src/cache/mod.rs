//! Módulo de cache (Redis opcional)
//!
//! Cache para validaciones_cruzadas con TTL = 6 horas
//! Sistema opera degradadamente sin Redis
//!
//! **Requirements: 10.6, 10.7, 12.1, 12.2**

use anyhow::Result;
use serde::{Deserialize, Serialize};
use tracing::{debug, info, warn};
use uuid::Uuid;

/// TTL para cache de validaciones cruzadas: 6 horas
const VALIDACION_TTL_SECONDS: usize = 6 * 60 * 60; // 6 hours

/// Cliente de cache Redis (opcional)
pub struct CacheCliente {
    redis: Option<redis::Client>,
}

impl CacheCliente {
    /// Crear cliente de cache
    ///
    /// Si redis_url no está disponible, el sistema operará sin cache (graceful degradation)
    pub fn new(redis_url: Option<&str>) -> Self {
        if let Some(url) = redis_url {
            match redis::Client::open(url) {
                Ok(client) => {
                    info!("✅ Redis cache habilitado");
                    return Self {
                        redis: Some(client),
                    };
                }
                Err(e) => {
                    warn!(
                        "⚠️  Error conectando a Redis: {} - continuando sin cache",
                        e
                    );
                }
            }
        } else {
            info!("ℹ️  Operating without Redis - caching disabled");
        }

        Self { redis: None }
    }

    /// Obtener validación desde cache
    pub async fn get_validacion(&self, insight_id: Uuid) -> Option<ValidacionCruzadaCache> {
        let redis_client = self.redis.as_ref()?;

        let key = format!("validacion:{}", insight_id);

        match redis_client.get_async_connection().await {
            Ok(mut con) => {
                match redis::cmd("GET")
                    .arg(&key)
                    .query_async::<_, Option<String>>(&mut con)
                    .await
                {
                    Ok(Some(json_str)) => {
                        match serde_json::from_str::<ValidacionCruzadaCache>(&json_str) {
                            Ok(validacion) => {
                                debug!("✅ Cache HIT para insight {}", insight_id);
                                Some(validacion)
                            }
                            Err(e) => {
                                warn!("Error deserializando cache: {}", e);
                                None
                            }
                        }
                    }
                    Ok(None) => {
                        debug!("Cache MISS para insight {}", insight_id);
                        None
                    }
                    Err(e) => {
                        warn!("Error leyendo Redis: {} - cache disabled", e);
                        None
                    }
                }
            }
            Err(e) => {
                warn!("Error obteniendo conexión Redis: {} - cache disabled", e);
                None
            }
        }
    }

    /// Guardar validación en cache con TTL
    pub async fn set_validacion(
        &self,
        insight_id: Uuid,
        validacion: &ValidacionCruzadaCache,
    ) -> Result<()> {
        let redis_client = match self.redis.as_ref() {
            Some(client) => client,
            None => return Ok(()), // Sin Redis, no hacer nada (graceful)
        };

        let key = format!("validacion:{}", insight_id);
        let json_str = serde_json::to_string(validacion)?;

        match redis_client.get_async_connection().await {
            Ok(mut con) => {
                match redis::cmd("SETEX")
                    .arg(&key)
                    .arg(VALIDACION_TTL_SECONDS)
                    .arg(&json_str)
                    .query_async::<_, ()>(&mut con)
                    .await
                {
                    Ok(_) => {
                        debug!("✅ Cache SET para insight {} (TTL: 6h)", insight_id);
                        Ok(())
                    }
                    Err(e) => {
                        warn!("Error escribiendo Redis: {} - continuando sin cache", e);
                        Ok(()) // No fallar el sistema por error de cache
                    }
                }
            }
            Err(e) => {
                warn!(
                    "Error obteniendo conexión Redis: {} - continuando sin cache",
                    e
                );
                Ok(())
            }
        }
    }

    /// Invalidar cache de validación
    pub async fn invalidate_validacion(&self, insight_id: Uuid) -> Result<()> {
        let redis_client = match self.redis.as_ref() {
            Some(client) => client,
            None => return Ok(()),
        };

        let key = format!("validacion:{}", insight_id);

        match redis_client.get_async_connection().await {
            Ok(mut con) => {
                match redis::cmd("DEL")
                    .arg(&key)
                    .query_async::<_, ()>(&mut con)
                    .await
                {
                    Ok(_) => {
                        debug!("✅ Cache INVALIDATE para insight {}", insight_id);
                        Ok(())
                    }
                    Err(e) => {
                        warn!("Error invalidando Redis: {} - continuando", e);
                        Ok(())
                    }
                }
            }
            Err(e) => {
                warn!("Error obteniendo conexión Redis: {} - continuando", e);
                Ok(())
            }
        }
    }

    /// Verificar si Redis está disponible
    pub async fn is_available(&self) -> bool {
        if let Some(redis_client) = self.redis.as_ref() {
            match redis_client.get_async_connection().await {
                Ok(mut con) => redis::cmd("PING")
                    .query_async::<_, String>(&mut con)
                    .await
                    .is_ok(),
                Err(_) => false,
            }
        } else {
            false
        }
    }
}

/// Estructura para cache de validación cruzada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidacionCruzadaCache {
    pub insight_id: Uuid,
    pub consenso_score: f64,
    pub estado_validacion: String,
    pub fuentes_confirmatorias: Vec<String>,
    pub fuentes_contradictorias: Vec<String>,
    pub fecha_primera_mencion: Option<chrono::NaiveDateTime>,
    pub fecha_ultima_actualizacion: Option<chrono::NaiveDateTime>,
    pub factor_decay: f64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cache_cliente_sin_redis() {
        let cache = CacheCliente::new(None);
        assert!(cache.redis.is_none());
    }

    #[test]
    fn test_validacion_ttl() {
        assert_eq!(VALIDACION_TTL_SECONDS, 6 * 60 * 60);
    }

    #[tokio::test]
    async fn test_is_available_sin_redis() {
        let cache = CacheCliente::new(None);
        let available = cache.is_available().await;
        assert!(!available);
    }

    #[test]
    fn test_validacion_cache_serialization() {
        let validacion = ValidacionCruzadaCache {
            insight_id: Uuid::new_v4(),
            consenso_score: 85.0,
            estado_validacion: "confirmado".to_string(),
            fuentes_confirmatorias: vec!["source1".to_string(), "source2".to_string()],
            fuentes_contradictorias: vec![],
            fecha_primera_mencion: None,
            fecha_ultima_actualizacion: None,
            factor_decay: 0.95,
        };

        let json = serde_json::to_string(&validacion).unwrap();
        let deserialized: ValidacionCruzadaCache = serde_json::from_str(&json).unwrap();

        assert_eq!(deserialized.consenso_score, 85.0);
        assert_eq!(deserialized.estado_validacion, "confirmado");
    }
}
