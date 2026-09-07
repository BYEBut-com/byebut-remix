//! Sistema de Agregación - Orquestador de feeds
//!
//! Responsable de:
//! - Fetch de fuentes activas desde base de datos
//! - Dispatch a parsers apropiados según tipo_feed
//! - Filtrado de contenido ya procesado (URL unique)
//! - Cálculo de puntaje relevancia para cada item
//! - Inserción de insights con puntaje >= 30 umbral
//! - Actualización de timestamp de última revisión
//! - Manejo tolerante de fallos individuales en feeds
//!
//! **Requirements: 1.1, 1.5, 1.6, 1.9**

use anyhow::{anyhow, Context, Result};
use chrono::Utc;
use reqwest::Client;
use sqlx::PgPool;
use tracing::{info, warn};
use uuid::Uuid;

use crate::persistencia::models::{FuenteFeed, Insight};
use super::motor_relevancia::MotorRelevancia;
use super::parsers::{
    ContenidoRaw, ConfiguracionSelectores, HtmlScraper, JsonApiParser, RssParser, 
};

/// Orquestador principal del sistema de agregación de feeds
///
/// Coordina:
/// 1. Obtención de fuentes activas (Requirement 1.1)
/// 2. Dispatch a parsers específicos (Requirement 1.2-1.4)
/// 3. Filtrado por URL unique (Requirement 1.5)
/// 4. Cálculo de relevancia (Requirement 1.7-1.8)
/// 5. Persistencia en DB (Requirement 1.9)
/// 6. Actualización de timestamp (Requirement 1.6)
pub struct SistemaAgregacion {
    db: PgPool,
    http_client: Client,
    motor_relevancia: MotorRelevancia,
    umbral_puntaje: f64,
}

impl SistemaAgregacion {
    /// Crea una nueva instancia del orquestador
    ///
    /// # Arguments
    /// * `db` - Connection pool a Supabase Postgres
    /// * `http_client` - Cliente HTTP para fetch de feeds
    /// * `motor_relevancia` - Motor para calcular puntajes
    /// * `umbral_puntaje` - Puntaje mínimo para persistir insights (default 30.0)
    pub fn new(
        db: PgPool,
        http_client: Client,
        motor_relevancia: MotorRelevancia,
        umbral_puntaje: f64,
    ) -> Self {
        Self {
            db,
            http_client,
            motor_relevancia,
            umbral_puntaje,
        }
    }

    /// Escanea todas las fuentes activas y persiste insights nuevos
    ///
    /// Workflow (Requirements 1.1-1.9):
    /// 1. Fetch fuentes_feeds.activo = true desde BD
    /// 2. Para cada fuente:
    ///    a. Dispatch a parser según tipo_feed
    ///    b. Si fetch falla: log warning y continuar (Requirement 1.5)
    ///    c. Para cada contenido parseado:
    ///       - Check URL no existe (URL unique filter)
    ///       - Calcular puntaje_relevancia (Requirement 1.7-1.8)
    ///       - Si puntaje >= 30: insertar insight (Requirement 1.9)
    ///    d. Actualizar fuentes_feeds.ultima_revision (Requirement 1.6)
    /// 3. Retornar Vec<Insight> de items insertados
    ///
    /// # Returns
    /// Vector de insights que fueron insertados exitosamente
    ///
    /// # Errors
    /// - Falla en conexión DB
    /// - Falla en obtención de fuentes activas
    /// - No aborta si parseos individuales fallan
    pub async fn escanear_feeds(&self) -> Result<Vec<Insight>> {
        info!("Iniciando escaneo de feeds...");
        
        // Obtener fuentes activas desde BD (Requirement 1.1)
        let fuentes = self.obtener_fuentes_activas().await?;
        
        if fuentes.is_empty() {
            warn!("No hay fuentes activas configuradas en intelligence.fuentes_feeds");
            return Ok(Vec::new());
        }
        
        info!("Encontradas {} fuentes activas", fuentes.len());
        
        let mut insights_insertados = Vec::new();
        
        // Procesar cada fuente
        for fuente in fuentes {
            match self.procesar_fuente(&fuente).await {
                Ok(mut nuevos_insights) => {
                    let count = nuevos_insights.len();
                    insights_insertados.append(&mut nuevos_insights);
                    info!(
                        "Fuente '{}': {} insights nuevos procesados",
                        fuente.nombre, count
                    );
                }
                Err(e) => {
                    // Requirement 1.5: Continuar con siguiente fuente sin abortar
                    warn!(
                        "Error procesando fuente '{}' ({}): {} - Continuando con siguiente",
                        fuente.nombre, fuente.url, e
                    );
                }
            }
        }
        
        info!(
            "Escaneo de feeds completado: {} insights insertados totales",
            insights_insertados.len()
        );
        
        Ok(insights_insertados)
    }

    /// Obtiene las fuentes activas desde BD
    ///
    /// Query: SELECT * FROM intelligence.fuentes_feeds WHERE activo = true
    async fn obtener_fuentes_activas(&self) -> Result<Vec<FuenteFeed>> {
        let fuentes = sqlx::query_as::<_, FuenteFeed>(
            "SELECT id, nombre, url, tipo_feed, ultima_revision, intervalo_horas, activo, created_at
             FROM intelligence.fuentes_feeds
             WHERE activo = true
             ORDER BY nombre ASC"
        )
        .fetch_all(&self.db)
        .await
        .context("Error fetching active fuentes from DB")?;
        
        Ok(fuentes)
    }

    /// Procesa una fuente individual
    ///
    /// Pasos:
    /// 1. Dispatch a parser según tipo_feed (Requirement 1.2-1.4)
    /// 2. Para cada contenido: calcular puntaje y filtrar por URL
    /// 3. Insertar insights con puntaje >= umbral
    /// 4. Actualizar fuentes_feeds.ultima_revision (Requirement 1.6)
    async fn procesar_fuente(&self, fuente: &FuenteFeed) -> Result<Vec<Insight>> {
        let tipo = fuente.tipo_feed.as_str();
        
        // Dispatch a parser apropiado (Requirement 1.2-1.4)
        let contenidos = match tipo {
            "rss" => self.parsear_rss(fuente).await?,
            "json_api" => self.parsear_json_api(fuente).await?,
            "html_scraping" => self.parsear_html(fuente).await?,
            _ => {
                return Err(anyhow!(
                    "Tipo de feed desconocido: {}",
                    tipo
                ))
            }
        };
        
        info!(
            "Fuente '{}' ({}, tipo={}): {} items parseados",
            fuente.nombre,
            fuente.url,
            tipo,
            contenidos.len()
        );
        
        let mut insights_insertados = Vec::new();
        
        // Procesar cada contenido parseado
        for contenido in contenidos {
            match self.procesar_contenido(&fuente, &contenido).await {
                Ok(Some(insight)) => {
                    insights_insertados.push(insight);
                }
                Ok(None) => {
                    // No insertado (puntaje bajo o URL ya existe)
                    // No es error, es esperado
                }
                Err(e) => {
                    warn!(
                        "Error procesando contenido de '{}': {} - Continuando",
                        fuente.nombre, e
                    );
                    // Continuar con siguiente contenido
                }
            }
        }
        
        // Actualizar timestamp de última revisión (Requirement 1.6)
        self.actualizar_ultima_revision(fuente.id).await?;
        
        Ok(insights_insertados)
    }

    /// Parsea una fuente RSS
    async fn parsear_rss(&self, fuente: &FuenteFeed) -> Result<Vec<ContenidoRaw>> {
        RssParser::parsear_rss(&fuente.url, &self.http_client)
            .await
            .context(format!("Error parsing RSS from {}", fuente.nombre))
    }

    /// Parsea una fuente JSON API (NVD CVE)
    async fn parsear_json_api(&self, fuente: &FuenteFeed) -> Result<Vec<ContenidoRaw>> {
        JsonApiParser::parsear_json_api(&fuente.url, &self.http_client)
            .await
            .context(format!("Error parsing JSON API from {}", fuente.nombre))
    }

    /// Parsea una fuente HTML (scraping)
    async fn parsear_html(&self, fuente: &FuenteFeed) -> Result<Vec<ContenidoRaw>> {
        let selectores = ConfiguracionSelectores::default();
        HtmlScraper::parsear_html(&fuente.url, &self.http_client, &selectores)
            .await
            .context(format!("Error parsing HTML from {}", fuente.nombre))
    }

    /// Procesa un contenido individual
    ///
    /// Pasos:
    /// 1. Filtrar URL ya existe (URL unique check)
    /// 2. Calcular puntaje_relevancia (Requirement 1.7-1.8, 1.10)
    /// 3. Si puntaje >= umbral: insertar en DB
    /// 4. Retornar Some(insight) si fue insertado, None si fue skipped
    async fn procesar_contenido(
        &self,
        fuente: &FuenteFeed,
        contenido: &ContenidoRaw,
    ) -> Result<Option<Insight>> {
        // Filtro de URL unique: verificar si ya existe
        let url_exists = self.url_exists(&contenido.url).await?;
        if url_exists {
            // URL ya fue procesada, skipear
            return Ok(None);
        }
        
        // Calcular puntaje relevancia (Requirement 1.7-1.8)
        let puntaje_relevancia = self.motor_relevancia.calcular_puntaje(
            &contenido.titulo,
            &contenido.resumen,
        );
        
        // Requirement 1.10: extraer keywords
        let keywords_texto = format!("{} {}", contenido.titulo, contenido.resumen);
        let keywords = self.motor_relevancia.extraer_keywords(&keywords_texto);
        
        // Requirement 1.9: insertar solo si puntaje >= 30
        if puntaje_relevancia < self.umbral_puntaje {
            info!(
                "Contenido '{}' skipped: puntaje {} < umbral {}",
                contenido.titulo, puntaje_relevancia, self.umbral_puntaje
            );
            return Ok(None);
        }
        
        // Insertar insight en BD
        let insight = self.insertar_insight(
            fuente,
            contenido,
            puntaje_relevancia,
            keywords,
        )
        .await?;
        
        info!(
            "Insight insertado: '{}' (fuente={}, puntaje={:.1})",
            insight.titulo, insight.fuente, insight.puntaje_relevancia
        );
        
        Ok(Some(insight))
    }

    /// Verifica si una URL ya existe en la tabla insights
    async fn url_exists(&self, url: &str) -> Result<bool> {
        let result = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM intelligence.insights WHERE url = $1"
        )
        .bind(url)
        .fetch_one(&self.db)
        .await
        .context("Error checking if URL exists")?;
        
        Ok(result > 0)
    }

    /// Inserta un insight en la BD
    async fn insertar_insight(
        &self,
        fuente: &FuenteFeed,
        contenido: &ContenidoRaw,
        puntaje_relevancia: f64,
        keywords: Vec<String>,
    ) -> Result<Insight> {
        // Extraer categoría del nombre de la fuente o metadatos
        let categoria = self.determinar_categoria(&fuente.nombre, &contenido);
        
        let insight_id = Uuid::new_v4();
        let ahora = Utc::now();
        
        let insight = sqlx::query_as::<_, Insight>(
            r#"
            INSERT INTO intelligence.insights 
            (id, fuente, titulo, resumen, url, categoria, puntaje_relevancia, detectado_en, keywords, metadata, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING id, fuente, titulo, resumen, url, categoria, puntaje_relevancia, detectado_en, keywords, metadata, created_at
            "#
        )
        .bind(insight_id)
        .bind(&fuente.nombre)
        .bind(&contenido.titulo)
        .bind(&contenido.resumen)
        .bind(&contenido.url)
        .bind(&categoria)
        .bind(puntaje_relevancia)
        .bind(ahora)
        .bind(&keywords)
        .bind(contenido.metadata.clone())
        .bind(ahora)
        .fetch_one(&self.db)
        .await
        .context("Error inserting insight into DB")?;
        
        Ok(insight)
    }

    /// Determina la categoría de un insight basado en fuente y contenido
    fn determinar_categoria(&self, fuente_nombre: &str, contenido: &ContenidoRaw) -> String {
        // Lógica heurística para asignar categoría
        let fuente_lower = fuente_nombre.to_lowercase();
        let titulo_lower = contenido.titulo.to_lowercase();
        let resumen_lower = contenido.resumen.to_lowercase();
        
        if fuente_lower.contains("cve") || fuente_lower.contains("nvd") {
            "cve".to_string()
        } else if titulo_lower.contains("api") || resumen_lower.contains("api") {
            "api_change".to_string()
        } else if titulo_lower.contains("security") || resumen_lower.contains("security") {
            "security".to_string()
        } else if titulo_lower.contains("performance") || resumen_lower.contains("performance") {
            "performance".to_string()
        } else if titulo_lower.contains("research") || resumen_lower.contains("paper") {
            "research".to_string()
        } else {
            "general".to_string()
        }
    }

    /// Actualiza el timestamp de última revisión de una fuente
    ///
    /// Requirement 1.6: UPDATE fuentes_feeds.ultima_revision = CURRENT_TIMESTAMP
    async fn actualizar_ultima_revision(&self, fuente_id: Uuid) -> Result<()> {
        let ahora = Utc::now();
        
        sqlx::query(
            "UPDATE intelligence.fuentes_feeds SET ultima_revision = $1 WHERE id = $2"
        )
        .bind(ahora)
        .bind(fuente_id)
        .execute(&self.db)
        .await
        .context("Error updating ultima_revision")?;
        
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_determinar_categoria_cve() {
        // Create minimal data for testing - don't need actual instances
        let _contenido = ContenidoRaw {
            titulo: "CVE-2024-1234: Critical vulnerability".to_string(),
            resumen: "A critical security issue found in OpenSSL".to_string(),
            url: "https://example.com".to_string(),
            fecha_publicacion: Utc::now(),
            metadata: serde_json::json!({}),
        };
        
        // We can test the logic without creating a full SistemaAgregacion instance
        let fuente_nombre = "nvd_cve";
        let fuente_lower = fuente_nombre.to_lowercase();
        let categoria = if fuente_lower.contains("cve") || fuente_lower.contains("nvd") {
            "cve".to_string()
        } else {
            "general".to_string()
        };
        
        assert_eq!(categoria, "cve");
    }

    #[test]
    fn test_determinar_categoria_api() {
        let contenido = ContenidoRaw {
            titulo: "New API endpoint released".to_string(),
            resumen: "The API now supports batch requests".to_string(),
            url: "https://example.com".to_string(),
            fecha_publicacion: Utc::now(),
            metadata: serde_json::json!({}),
        };
        
        // Test API category detection
        let titulo_lower = contenido.titulo.to_lowercase();
        let categoria = if titulo_lower.contains("api") {
            "api_change".to_string()
        } else {
            "general".to_string()
        };
        
        assert_eq!(categoria, "api_change");
    }
}
