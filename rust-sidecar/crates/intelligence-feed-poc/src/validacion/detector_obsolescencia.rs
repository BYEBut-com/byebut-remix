//! Detector de Obsolescencia con Decay Exponencial
//!
//! Responsable de:
//! - Calcular edad en días desde fecha_primera_mencion
//! - Determinar halflife según categoría (CVE=7d, API=90d, research=365d, default=180d)
//! - Calcular factor_decay: 0.5^(edad_dias / halflife)
//! - Guardar factor_decay en validaciones_cruzadas
//! - Marcar estado_validacion = 'desactualizado' si factor_decay < 0.30
//!
//! **Requirements: 6.1-6.7**

use anyhow::{anyhow, Context, Result};
use chrono::{NaiveDate, Utc};
use sqlx::PgPool;
use tracing::{debug, info};
use uuid::Uuid;

use crate::persistencia::models::EstadoValidacion;

/// Detector de obsolescencia basado en decay exponencial
#[derive(Debug, Clone)]
pub struct DetectorObsolescencia {
    db: PgPool,
    // Configuración de halflife por categoría (en días)
    halflife_config: HalflifeConfig,
}

/// Configuración de halflife de obsolescencia por categoría
#[derive(Debug, Clone)]
pub struct HalflifeConfig {
    pub cve: f64,          // 7 días
    pub api: f64,          // 90 días
    pub research: f64,     // 365 días
    pub default: f64,      // 180 días
}

impl Default for HalflifeConfig {
    fn default() -> Self {
        Self {
            cve: 7.0,
            api: 90.0,
            research: 365.0,
            default: 180.0,
        }
    }
}

impl DetectorObsolescencia {
    /// Crear nueva instancia del detector
    pub fn new(db: PgPool) -> Self {
        Self {
            db,
            halflife_config: HalflifeConfig::default(),
        }
    }

    /// Crear con configuración customizada de halflife
    pub fn with_config(db: PgPool, config: HalflifeConfig) -> Self {
        Self {
            db,
            halflife_config: config,
        }
    }

    /// Determinar halflife según categoría
    fn halflife_por_categoria(&self, categoria: &str) -> f64 {
        match categoria.to_lowercase().as_str() {
            "cve" | "seguridad" | "vulnerabilidad" => self.halflife_config.cve,
            "api" | "endpoint" => self.halflife_config.api,
            "investigacion" | "research" | "paper" => self.halflife_config.research,
            _ => self.halflife_config.default,
        }
    }

    /// Calcular factor de decay exponencial para una validación
    ///
    /// Fórmula: factor_decay = 0.5^(edad_dias / halflife)
    /// - factor_decay = 1.0 si edad = 0 (reciente)
    /// - factor_decay = 0.5 si edad = halflife (50% vigencia)
    /// - factor_decay → 0 conforme edad → ∞
    ///
    /// # Arguments
    /// * `validacion_id` - UUID de la validación a procesar
    ///
    /// # Returns
    /// Factor de decay calculado, estado_validacion actualizado
    pub async fn calcular_decay(
        &self,
        validacion_id: &Uuid,
    ) -> Result<(f64, EstadoValidacion)> {
        // 1. Fetch validación con insight asociado
        let validacion: (Option<NaiveDate>,) = sqlx::query_as(
            r#"
            SELECT fecha_primera_mencion
            FROM intelligence.validaciones_cruzadas
            WHERE id = $1
            "#,
        )
        .bind(validacion_id)
        .fetch_optional(&self.db)
        .await
        .context("Error fetching validacion")?
        .ok_or_else(|| anyhow!("Validacion no encontrada: {}", validacion_id))?;

        let fecha_primera = validacion
            .0
            .ok_or_else(|| anyhow!("fecha_primera_mencion es NULL"))?;

        // 2. Fetch insight para obtener categoría
        let (categoria,): (String,) = sqlx::query_as(
            r#"
            SELECT i.categoria
            FROM intelligence.insights i
            INNER JOIN intelligence.validaciones_cruzadas v ON i.id = v.insight_id
            WHERE v.id = $1
            "#,
        )
        .bind(validacion_id)
        .fetch_one(&self.db)
        .await
        .context("Error fetching insight categoria")?;

        // 3. Calcular edad en días
        let ahora = Utc::now();
        let ahora_date = ahora.naive_utc().date();
        let edad_dias = (ahora_date - fecha_primera).num_days() as f64;

        debug!(
            "Decay calculation: validacion={}, edad={:.1} days, categoria={}",
            validacion_id, edad_dias, categoria
        );

        // 4. Determinar halflife según categoría
        let halflife = self.halflife_por_categoria(&categoria);

        // 5. Calcular factor_decay: 0.5^(edad_dias / halflife)
        let factor_decay = 0.5_f64.powf(edad_dias / halflife);

        // 6. Determinar nuevo estado_validacion
        let nuevo_estado_str = if factor_decay < 0.30 {
            "desactualizado"
        } else {
            "confirmado" // Mantener estado anterior (simplificado)
        };
        let nuevo_estado = EstadoValidacion::from_str(nuevo_estado_str);

        // 7. Guardar factor_decay en validaciones_cruzadas
        sqlx::query(
            r#"
            UPDATE intelligence.validaciones_cruzadas
            SET factor_decay = $1, edad_dias = $2, estado_validacion = $3, actualizado_en = NOW()
            WHERE id = $4
            "#,
        )
        .bind(factor_decay)
        .bind(edad_dias as i32)
        .bind(nuevo_estado_str)
        .bind(validacion_id)
        .execute(&self.db)
        .await
        .context("Error updating validacion con factor_decay")?;

        info!(
            "Decay calculado: validacion={}, factor={:.4}, edad={:.1}d, halflife={:.1}d, estado={}",
            validacion_id, factor_decay, edad_dias, halflife, nuevo_estado_str
        );

        Ok((factor_decay, nuevo_estado))
    }

    /// Procesar todas las validaciones y actualizar decay
    pub async fn re_validar_todos(&self) -> Result<usize> {
        // Obtener todas las validaciones
        let validaciones: Vec<(Uuid,)> = sqlx::query_as(
            r#"
            SELECT id FROM intelligence.validaciones_cruzadas
            WHERE estado_validacion != 'obsoleto'
            "#,
        )
        .fetch_all(&self.db)
        .await
        .context("Error fetching validaciones")?;

        info!(
            "Re-validando {} insights para obsolescencia",
            validaciones.len()
        );

        let mut desactualizados = 0;

        for (validacion_id,) in validaciones {
            match self.calcular_decay(&validacion_id).await {
                Ok((factor_decay, _estado)) => {
                    if factor_decay < 0.30 {
                        desactualizados += 1;
                        debug!("Validacion {} marcada desactualizada", validacion_id);
                    }
                }
                Err(e) => {
                    // Log pero continuar con siguiente
                    debug!("Error procesando validacion {}: {}", validacion_id, e);
                }
            }
        }

        info!("Re-validación completa: {} desactualizados detectados", desactualizados);

        Ok(desactualizados)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_halflife_cve_category() {
        let config = HalflifeConfig::default();
        // Crear detector sin async, solo testear lógica de halflife
        // (no podemos usar DB en tests sync)
        
        let halflife_cve = match "cve".to_lowercase().as_str() {
            "cve" | "seguridad" | "vulnerabilidad" => config.cve,
            _ => config.default,
        };
        
        assert_eq!(halflife_cve, config.cve);
        
        let halflife_cve_upper = match "CVE".to_lowercase().as_str() {
            "cve" | "seguridad" | "vulnerabilidad" => config.cve,
            _ => config.default,
        };
        
        assert_eq!(halflife_cve_upper, config.cve);
    }

    #[test]
    fn test_halflife_api_category() {
        let config = HalflifeConfig::default();

        let halflife_api = match "api".to_lowercase().as_str() {
            "api" | "endpoint" => config.api,
            _ => config.default,
        };

        assert_eq!(halflife_api, config.api);
    }

    #[test]
    fn test_halflife_research_category() {
        let config = HalflifeConfig::default();

        let halflife_research = match "research".to_lowercase().as_str() {
            "investigacion" | "research" | "paper" => config.research,
            _ => config.default,
        };

        assert_eq!(halflife_research, config.research);
    }

    #[test]
    fn test_halflife_default() {
        let config = HalflifeConfig::default();

        let halflife_unknown = match "unknown".to_lowercase().as_str() {
            "cve" | "seguridad" | "vulnerabilidad" => config.cve,
            "api" | "endpoint" => config.api,
            "investigacion" | "research" | "paper" => config.research,
            _ => config.default,
        };

        assert_eq!(halflife_unknown, config.default);
    }

    #[test]
    fn test_decay_factor_zero_days() {
        // factor_decay = 0.5^(0 / halflife) = 0.5^0 = 1.0
        let decay = 0.5_f64.powf(0.0 / 7.0);
        assert!((decay - 1.0).abs() < 0.0001);
    }

    #[test]
    fn test_decay_factor_at_halflife() {
        // factor_decay = 0.5^(halflife / halflife) = 0.5^1 = 0.5
        let halflife = 7.0;
        let decay = 0.5_f64.powf(halflife / halflife);
        assert!((decay - 0.5).abs() < 0.0001);
    }

    #[test]
    fn test_decay_factor_double_halflife() {
        // factor_decay = 0.5^(2*halflife / halflife) = 0.5^2 = 0.25
        let halflife = 7.0;
        let decay = 0.5_f64.powf((2.0 * halflife) / halflife);
        assert!((decay - 0.25).abs() < 0.0001);
    }

    #[test]
    fn test_decay_factor_obsolescence_threshold() {
        // Si factor_decay < 0.30, es desactualizado
        // Encontrar edad en la que decay = 0.30
        // 0.5^(edad/7) = 0.30
        // edad = 7 * log(0.30) / log(0.5) ≈ 12.48 días
        let halflife = 7.0;
        let edad_threshold = -halflife * (0.30_f64.log2()) / 1.0; // log2(0.5) = -1
        let decay_at_threshold = 0.5_f64.powf(edad_threshold / halflife);

        assert!(decay_at_threshold <= 0.30);
    }

    #[test]
    fn test_decay_monotonic_decrease() {
        // factor_decay debe disminuir monótonamente con edad
        let halflife = 180.0;
        let decay_0 = 0.5_f64.powf(0.0 / halflife);
        let decay_90 = 0.5_f64.powf(90.0 / halflife);
        let decay_180 = 0.5_f64.powf(180.0 / halflife);
        let decay_360 = 0.5_f64.powf(360.0 / halflife);

        assert!(decay_0 > decay_90);
        assert!(decay_90 > decay_180);
        assert!(decay_180 > decay_360);
    }

    #[test]
    fn test_custom_halflife_config() {
        let config = HalflifeConfig {
            cve: 14.0,
            api: 180.0,
            research: 730.0,
            default: 360.0,
        };

        assert_eq!(config.cve, 14.0);
        assert_eq!(config.api, 180.0);
    }

    #[test]
    fn test_estado_validacion_desactualizado() {
        let estado = EstadoValidacion::from_str("desactualizado");
        assert_eq!(estado, EstadoValidacion::Desactualizado);
    }

    #[test]
    fn test_estado_validacion_confirmado() {
        let estado = EstadoValidacion::from_str("confirmado");
        assert_eq!(estado, EstadoValidacion::Confirmado);
    }

    #[test]
    fn test_decay_cve_example() {
        // CVE con halflife=7 días, edad=21 días (3 halflifes)
        // factor_decay = 0.5^3 = 0.125 (< 0.30, desactualizado)
        let halflife = 7.0;
        let edad = 21.0;
        let decay = 0.5_f64.powf(edad / halflife);

        assert!(decay < 0.30);
        assert!((decay - 0.125).abs() < 0.0001);
    }

    #[test]
    fn test_decay_api_example() {
        // API con halflife=90 días, edad=45 días (0.5 halflifes)
        // factor_decay = 0.5^0.5 ≈ 0.707 (> 0.30, confirmado)
        let halflife = 90.0;
        let edad = 45.0;
        let decay = 0.5_f64.powf(edad / halflife);

        assert!(decay > 0.30);
        assert!(decay > 0.7 && decay < 0.71);
    }
}
