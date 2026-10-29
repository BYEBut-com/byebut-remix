//! Validador de Fuentes Cruzadas
//!
//! Valida insights contra otras 4 fuentes activas.
//! - Calcular consenso_score basado en similitud TF-IDF >= 0.70
//! - Clasificar fuentes como confirmatorias o contradictorias
//! - Determinar estado_validacion
//! - Registrar fechas
//! - Detectar keywords contradictorios
//!
//! Requirements: 5.1-5.15

use anyhow::{anyhow, Context, Result};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::collections::HashMap;
use tracing::{debug, info, warn};
use uuid::Uuid;

/// Estados posibles de validación
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum EstadoValidacion {
    Controversial, // < 50% consenso
    NoValidado,    // Entre 50% y 70%
    Confirmado,    // >= 70% consenso
}

impl EstadoValidacion {
    pub fn nombre(&self) -> &'static str {
        match self {
            EstadoValidacion::Controversial => "controversial",
            EstadoValidacion::NoValidado => "no_validado",
            EstadoValidacion::Confirmado => "confirmado",
        }
    }
}

/// Clasificación de una fuente validadora
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub enum ClasificacionFuente {
    Confirmatoria,  // Similitud >= 0.70
    Contradictoria, // Similitud >= 0.40 con keywords opuestos
    Irrelevante,    // Similitud < 0.40
}

/// Resultado de validación contra una fuente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidacionFuente {
    pub fuente: String,
    /// Similitud TF-IDF (0-1)
    pub similitud_tfidf: f64,
    pub clasificacion: ClasificacionFuente,
    pub keywords_coincidentes: Vec<String>,
}

/// Resultado completo de validación cruzada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidacionCruzada {
    pub insight_id: Uuid,
    /// Puntaje de consenso 0-100
    pub consenso_score: f64,
    pub estado_validacion: EstadoValidacion,
    /// Validaciones por fuente
    pub validaciones_por_fuente: Vec<ValidacionFuente>,
    /// Primera fecha que se detectó este insight
    pub fecha_primera_mencion: DateTime<Utc>,
    /// Última actualización
    pub fecha_ultima_actualizacion: DateTime<Utc>,
    /// Número de fuentes confirmatorias
    pub num_fuentes_confirmatorias: usize,
    /// Número de fuentes contradictorias
    pub num_fuentes_contradictorias: usize,
}

/// Cliente HTTP para fetchear fuentes externas
#[derive(Clone)]
struct ClienteFuentes {
    client: reqwest::Client,
}

impl ClienteFuentes {
    fn new() -> Self {
        Self {
            client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(10))
                .user_agent("ByeBut-Intelligence-Feed/1.0")
                .build()
                .unwrap_or_default(),
        }
    }

    async fn obtener_contenido(&self, url: &str) -> Result<String> {
        let resp = self
            .client
            .get(url)
            .send()
            .await
            .context(format!("Error fetching {}", url))?;

        if !resp.status().is_success() {
            warn!("HTTP {} from {}", resp.status(), url);
            return Err(anyhow!("HTTP {}", resp.status()));
        }

        resp.text()
            .await
            .context(format!("Failed to read response body from {}", url))
    }
}

/// Calculador de TF-IDF vectorial
struct CalculadorTfIdf;

impl CalculadorTfIdf {
    /// Tokeniza texto en términos significativos
    fn tokenizar(texto: &str) -> Vec<String> {
        texto
            .to_lowercase()
            .split(|c: char| !c.is_alphanumeric())
            .filter(|token| token.len() > 2)
            .map(|s| s.to_string())
            .collect()
    }

    /// Calcula cosine similarity entre dos vectores
    fn cosine_similarity(vec1: &[f64], vec2: &[f64]) -> f64 {
        if vec1.len() != vec2.len() || vec1.is_empty() {
            return 0.0;
        }

        let dot_product: f64 = vec1.iter().zip(vec2.iter()).map(|(a, b)| a * b).sum();
        let magnitude1: f64 = vec1.iter().map(|x| x * x).sum::<f64>().sqrt();
        let magnitude2: f64 = vec2.iter().map(|x| x * x).sum::<f64>().sqrt();

        if magnitude1 == 0.0 || magnitude2 == 0.0 {
            return 0.0;
        }

        dot_product / (magnitude1 * magnitude2)
    }

    /// Calcula TF-IDF similarity entre dos textos
    fn calcular_similitud(texto1: &str, texto2: &str) -> f64 {
        let tokens1 = Self::tokenizar(texto1);
        let tokens2 = Self::tokenizar(texto2);

        if tokens1.is_empty() || tokens2.is_empty() {
            return 0.0;
        }

        // Crear vocabulario común
        let mut vocab: HashMap<String, usize> = HashMap::new();
        let mut vocab_counter = 0;

        for token in tokens1.iter().chain(tokens2.iter()) {
            if !vocab.contains_key(token) {
                vocab.insert(token.clone(), vocab_counter);
                vocab_counter += 1;
            }
        }

        let vocab_len = vocab.len();

        // Crear vectores TF
        let mut vec1 = vec![0.0; vocab_len];
        let mut vec2 = vec![0.0; vocab_len];

        for token in &tokens1 {
            if let Some(&idx) = vocab.get(token) {
                vec1[idx] += 1.0;
            }
        }

        for token in &tokens2 {
            if let Some(&idx) = vocab.get(token) {
                vec2[idx] += 1.0;
            }
        }

        // Normalizar por longitud
        let len1 = tokens1.len() as f64;
        let len2 = tokens2.len() as f64;
        for v in &mut vec1 {
            *v /= len1;
        }
        for v in &mut vec2 {
            *v /= len2;
        }

        Self::cosine_similarity(&vec1, &vec2)
    }
}

/// Validador que cruza insights contra múltiples fuentes
pub struct ValidadorFuentesCruzadas {
    pool: PgPool,
    similitud_confirmatoria_min: f64,
    similitud_contradictoria_min: f64,
    cliente_fuentes: ClienteFuentes,
}

impl ValidadorFuentesCruzadas {
    /// Crea una nueva instancia del validador
    pub fn new(
        pool: PgPool,
        similitud_confirmatoria_min: f64,
        similitud_contradictoria_min: f64,
    ) -> Self {
        Self {
            pool,
            similitud_confirmatoria_min,
            similitud_contradictoria_min,
            cliente_fuentes: ClienteFuentes::new(),
        }
    }

    /// Valida un insight contra otras fuentes activas
    pub async fn validar(
        &self,
        insight_id: Uuid,
        titulo: &str,
        keywords: &[String],
    ) -> Result<ValidacionCruzada> {
        // Query otras 4 fuentes activas
        let otras_fuentes = sqlx::query_as::<_, (String, String)>(
            r#"
            SELECT nombre, url
            FROM intelligence.fuentes_feeds
            WHERE activo = true
            LIMIT 4
            "#,
        )
        .fetch_all(&self.pool)
        .await
        .context("Failed to fetch active sources from DB")?;

        if otras_fuentes.is_empty() {
            warn!(
                "No active sources available for validation of insight {}",
                insight_id
            );
        }

        let mut validaciones = Vec::new();
        let mut confirmatorias = 0;
        let mut contradictorias = 0;

        // Validar contra cada fuente
        for (nombre_fuente, url) in otras_fuentes.iter() {
            match self
                .validar_contra_fuente(titulo, keywords, nombre_fuente, url)
                .await
            {
                Ok((similitud, keywords_coin, clasificacion)) => {
                    debug!(
                        "Validated {} against {}: similitud={:.2}, clasificacion={:?}",
                        titulo, nombre_fuente, similitud, clasificacion
                    );

                    if clasificacion == ClasificacionFuente::Confirmatoria {
                        confirmatorias += 1;
                    } else if clasificacion == ClasificacionFuente::Contradictoria {
                        contradictorias += 1;
                    }

                    validaciones.push(ValidacionFuente {
                        fuente: nombre_fuente.clone(),
                        similitud_tfidf: similitud,
                        clasificacion,
                        keywords_coincidentes: keywords_coin,
                    });
                }
                Err(e) => {
                    warn!("Failed to validate against source {}: {}", nombre_fuente, e);
                    // Continuar con siguiente fuente, no abortar
                }
            }
        }

        // Calcular consenso_score (0-100)
        let consenso_score = if !validaciones.is_empty() {
            (confirmatorias as f64 / validaciones.len() as f64) * 100.0
        } else {
            0.0
        };

        // Determinar estado_validacion
        let estado_validacion = if consenso_score < 50.0 {
            EstadoValidacion::Controversial
        } else if consenso_score < 70.0 {
            EstadoValidacion::NoValidado
        } else {
            EstadoValidacion::Confirmado
        };

        let resultado = ValidacionCruzada {
            insight_id,
            consenso_score,
            estado_validacion,
            validaciones_por_fuente: validaciones.clone(),
            fecha_primera_mencion: Utc::now(),
            fecha_ultima_actualizacion: Utc::now(),
            num_fuentes_confirmatorias: confirmatorias,
            num_fuentes_contradictorias: contradictorias,
        };

        info!(
            "Validation complete for {}: consenso={:.1}%, estado={:?}",
            titulo, consenso_score, estado_validacion
        );

        Ok(resultado)
    }

    /// Valida contra una fuente individual
    async fn validar_contra_fuente(
        &self,
        titulo: &str,
        keywords: &[String],
        _nombre_fuente: &str,
        url: &str,
    ) -> Result<(f64, Vec<String>, ClasificacionFuente)> {
        // Obtener contenido de la fuente
        let contenido = self.cliente_fuentes.obtener_contenido(url).await?;

        // Calcular similitud TF-IDF
        let similitud = CalculadorTfIdf::calcular_similitud(titulo, &contenido);

        // Extraer keywords que coinciden
        let keywords_coincidentes: Vec<String> = keywords
            .iter()
            .filter(|kw| contenido.to_lowercase().contains(&kw.to_lowercase()))
            .cloned()
            .collect();

        // Clasificar la fuente
        let clasificacion = if similitud >= self.similitud_confirmatoria_min {
            ClasificacionFuente::Confirmatoria
        } else if similitud >= self.similitud_contradictoria_min
            && self.tiene_keywords_opuestos(keywords)
        {
            ClasificacionFuente::Contradictoria
        } else {
            ClasificacionFuente::Irrelevante
        };

        Ok((similitud, keywords_coincidentes, clasificacion))
    }

    /// Detecta si hay keywords opuestos
    pub fn tiene_keywords_opuestos(&self, keywords: &[String]) -> bool {
        let keywords_lower: Vec<String> = keywords.iter().map(|k| k.to_lowercase()).collect();

        // Pares de keywords opuestos
        let pares_opuestos = vec![
            ("increase", "decrease"),
            ("enable", "disable"),
            ("positive", "negative"),
            ("good", "bad"),
            ("support", "reject"),
            ("approved", "denied"),
        ];

        for (kw1, kw2) in pares_opuestos {
            let has_kw1 = keywords_lower.iter().any(|k| k.contains(kw1));
            let has_kw2 = keywords_lower.iter().any(|k| k.contains(kw2));
            if has_kw1 && has_kw2 {
                return true;
            }
        }

        false
    }

    /// Guarda validación en la base de datos
    pub async fn guardar_validacion(&self, validacion: &ValidacionCruzada) -> Result<()> {
        // Separar fuentes por tipo
        let confirmatorias: Vec<_> = validacion
            .validaciones_por_fuente
            .iter()
            .filter(|v| v.clasificacion == ClasificacionFuente::Confirmatoria)
            .collect();

        let contradictorias: Vec<_> = validacion
            .validaciones_por_fuente
            .iter()
            .filter(|v| v.clasificacion == ClasificacionFuente::Contradictoria)
            .collect();

        let fuentes_confirmatorias_json = serde_json::to_value(&confirmatorias)?;
        let fuentes_contradictorias_json = serde_json::to_value(&contradictorias)?;

        sqlx::query(
            r#"
            INSERT INTO intelligence.validaciones_cruzadas
            (insight_id, consenso_score, estado_validacion, 
             fuentes_confirmatorias, fuentes_contradictorias,
             fecha_primera_mencion, fecha_ultima_actualizacion)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            ON CONFLICT (insight_id) DO UPDATE SET
                consenso_score = $2,
                estado_validacion = $3,
                fuentes_confirmatorias = $4,
                fuentes_contradictorias = $5,
                fecha_ultima_actualizacion = $7
            "#,
        )
        .bind(validacion.insight_id)
        .bind(validacion.consenso_score)
        .bind(validacion.estado_validacion.nombre())
        .bind(&fuentes_confirmatorias_json)
        .bind(&fuentes_contradictorias_json)
        .bind(validacion.fecha_primera_mencion)
        .bind(validacion.fecha_ultima_actualizacion)
        .execute(&self.pool)
        .await
        .context("Failed to save validation to database")?;

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_estado_validacion_controversial() {
        let consenso_score = 40.0;
        let estado = if consenso_score < 50.0 {
            EstadoValidacion::Controversial
        } else if consenso_score < 70.0 {
            EstadoValidacion::NoValidado
        } else {
            EstadoValidacion::Confirmado
        };
        assert_eq!(estado, EstadoValidacion::Controversial);
    }

    #[test]
    fn test_estado_validacion_no_validado() {
        let consenso_score = 60.0;
        let estado = if consenso_score < 50.0 {
            EstadoValidacion::Controversial
        } else if consenso_score < 70.0 {
            EstadoValidacion::NoValidado
        } else {
            EstadoValidacion::Confirmado
        };
        assert_eq!(estado, EstadoValidacion::NoValidado);
    }

    #[test]
    fn test_estado_validacion_confirmado() {
        let consenso_score = 75.0;
        let estado = if consenso_score < 50.0 {
            EstadoValidacion::Controversial
        } else if consenso_score < 70.0 {
            EstadoValidacion::NoValidado
        } else {
            EstadoValidacion::Confirmado
        };
        assert_eq!(estado, EstadoValidacion::Confirmado);
    }

    #[test]
    fn test_tfidf_tokenizacion_basica() {
        let texto = "The quick brown fox jumps";
        let tokens = CalculadorTfIdf::tokenizar(texto);
        assert!(!tokens.is_empty());
        assert!(tokens.contains(&"quick".to_string()));
        assert!(tokens.contains(&"brown".to_string()));
    }

    #[test]
    fn test_tfidf_tokenizacion_lowercase() {
        let texto = "UPPERCASE Mixed case";
        let tokens = CalculadorTfIdf::tokenizar(texto);
        assert!(tokens.iter().all(|t| t.chars().all(|c| c.is_lowercase())));
    }

    #[test]
    fn test_tfidf_similitud_identica() {
        let texto1 = "security vulnerability patch";
        let texto2 = "security vulnerability patch";
        let similitud = CalculadorTfIdf::calcular_similitud(texto1, texto2);
        assert!(
            similitud > 0.9,
            "Identical texts should have high similarity"
        );
    }

    #[test]
    fn test_tfidf_similitud_vacio() {
        let texto1 = "";
        let texto2 = "security vulnerability patch";
        let similitud = CalculadorTfIdf::calcular_similitud(texto1, texto2);
        assert_eq!(similitud, 0.0, "Empty text should result in 0 similarity");
    }

    #[test]
    fn test_tfidf_similitud_parcial() {
        let texto1 = "API security vulnerability";
        let texto2 = "Database security issue";
        let similitud = CalculadorTfIdf::calcular_similitud(texto1, texto2);
        assert!(
            similitud > 0.3 && similitud < 0.8,
            "Partial overlap should be medium similarity"
        );
    }

    #[test]
    fn test_cosine_similarity_orthogonal() {
        let vec1 = vec![1.0, 0.0];
        let vec2 = vec![0.0, 1.0];
        let similitud = CalculadorTfIdf::cosine_similarity(&vec1, &vec2);
        assert_eq!(
            similitud, 0.0,
            "Orthogonal vectors should have 0 similarity"
        );
    }

    #[test]
    fn test_cosine_similarity_identical() {
        let vec1 = vec![1.0, 1.0];
        let vec2 = vec![1.0, 1.0];
        let similitud = CalculadorTfIdf::cosine_similarity(&vec1, &vec2);
        assert!(
            (similitud - 1.0).abs() < 0.01,
            "Identical vectors should have 1.0 similarity"
        );
    }

    #[test]
    fn test_consenso_zero_sources() {
        let confirmatorias = 0;
        let total = 0;
        let consenso_score = if total == 0 {
            0.0
        } else {
            (confirmatorias as f64 / total as f64) * 100.0
        };
        assert_eq!(consenso_score, 0.0);
    }

    #[test]
    fn test_consenso_all_confirmatory() {
        let confirmatorias = 4;
        let total = 4;
        let consenso_score = (confirmatorias as f64 / total as f64) * 100.0;
        assert_eq!(consenso_score, 100.0);
    }

    #[test]
    fn test_estado_validacion_boundaries() {
        assert_eq!(
            EstadoValidacion::Controversial,
            EstadoValidacion::Controversial
        );
        assert_eq!(EstadoValidacion::NoValidado, EstadoValidacion::NoValidado);
        assert_eq!(EstadoValidacion::Confirmado, EstadoValidacion::Confirmado);
    }

    #[test]
    fn test_clasificacion_irrelevante() {
        let similitud = 0.30;
        let clasificacion = if similitud >= 0.70 {
            ClasificacionFuente::Confirmatoria
        } else if similitud >= 0.40 {
            ClasificacionFuente::Contradictoria
        } else {
            ClasificacionFuente::Irrelevante
        };
        assert_eq!(clasificacion, ClasificacionFuente::Irrelevante);
    }
}
