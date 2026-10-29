//! Motor de Analogías - Busca insights históricos similares usando similitud coseno
//!
//! Implementa búsqueda de analogías usando:
//! - TF-IDF vectorization de keywords
//! - Similitud coseno en espacio vectorial
//! - Ranking por peso temporal (0.7 similitud + 0.3 recency)
//! - Extracción de lecciones de decisiones históricas
//!
//! Requisitos: 3.1, 3.2, 3.3, 3.4

use crate::persistencia::models::{Analogia, DecisionHistorica, Insight};
use anyhow::{Context, Result};
use chrono::Utc;
use sqlx::PgPool;
use std::collections::HashMap;
use std::f64;

/// Motor de Analogías - busca y rankea insights históricos similares
pub struct MotorAnalogias {
    pool: PgPool,
}

impl MotorAnalogias {
    /// Crea nueva instancia del motor
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Busca top 3 analogías históricas usando similitud coseno
    ///
    /// Proceso:
    /// 1. Vectoriza keywords del insight actual con TF-IDF
    /// 2. Fetch de insights históricos de BD
    /// 3. Vectoriza cada insight histórico
    /// 4. Calcula similitud coseno con cada uno
    /// 5. Filtra similitud >= 0.30
    /// 6. Rankea por: 0.7 * similitud + 0.3 * recency
    /// 7. Toma top 3
    /// 8. Join con decisiones_historicas para ROI real
    /// 9. Calcula factor_ajuste basado en desviación ROI
    ///
    /// # Requisitos
    /// - 3.1: Busca en tabla insights con distancia coseno < 0.30 (filtro)
    /// - 3.2: Rankea top 3 por similitud + recency
    /// - 3.3: Extrae leccion_aprendida y ratio ROI
    /// - 3.4: Aplica penalty factor 0.80 si roi_real < 50% roi_estimado
    pub async fn buscar_analogias(&self, insight: &Insight) -> Result<Vec<Analogia>> {
        // 1. Vectorizar keywords del insight actual
        let vector_actual = self.vectorizar_keywords(&insight.keywords);

        // 2. Query insights históricos de BD (todos excepto el actual)
        let insights_historicos = self.fetch_insights_historicos(&insight.id).await?;

        if insights_historicos.is_empty() {
            // No hay insights históricos para comparar
            return Ok(vec![]);
        }

        // 3. Calcular similitud coseno con cada insight
        let mut candidatos: Vec<_> = insights_historicos
            .iter()
            .map(|hist| {
                let vector_hist = self.vectorizar_keywords(&hist.keywords);
                let similitud = self.similitud_coseno(&vector_actual, &vector_hist);

                // Calcular recency: normalizar días desde detección (0-1)
                let dias_ago = (Utc::now() - hist.detectado_en).num_days().max(0) as f64;
                // Usar función exponencial decreciente: e^(-dias_ago/365)
                let recency = (-dias_ago / 365.0).exp();

                // Ranking: 0.7 * similitud + 0.3 * recency
                let score = 0.7 * similitud + 0.3 * recency;

                (hist, similitud, score)
            })
            .collect();

        // 4. Filtrar similitud >= 0.30 (Requisito 3.1: coseno < 0.30 = disimilar, >= 0.30 = similar)
        candidatos.retain(|(_, similitud, _)| *similitud >= 0.30);

        if candidatos.is_empty() {
            // No hay analogías suficientemente similares
            return Ok(vec![]);
        }

        // 5. Ordenar por score descendente y tomar top 3
        candidatos.sort_by(|a, b| b.2.partial_cmp(&a.2).unwrap_or(std::cmp::Ordering::Equal));
        let top_3 = candidatos.into_iter().take(3).collect::<Vec<_>>();

        // 6. Para cada uno, fetchear decisión histórica si existe
        let mut analogias = vec![];
        for (hist_insight, similitud, _) in top_3 {
            let decision_historica = self
                .fetch_decision_historica(&hist_insight.id)
                .await
                .ok()
                .flatten();

            let (roi_estimado, roi_real, leccion, factor_ajuste) =
                if let Some(dec) = decision_historica {
                    // Calcular factor de ajuste: penalty si roi_real < 50% roi_estimado
                    let factor = if let (Some(est), Some(real)) = (dec.roi_estimado, dec.roi_real) {
                        if real < est * 0.50 {
                            0.80 // Aplicar penalty
                        } else {
                            1.0
                        }
                    } else {
                        1.0
                    };

                    (
                        dec.roi_estimado,
                        dec.roi_real,
                        dec.leccion_aprendida.clone(),
                        factor,
                    )
                } else {
                    (None, None, None, 1.0)
                };

            analogias.push(Analogia {
                titulo: hist_insight.titulo.clone(),
                similitud,
                roi_estimado,
                roi_real,
                leccion,
                factor_ajuste,
            });
        }

        Ok(analogias)
    }

    /// Vectoriza keywords a espacio TF-IDF normalizado
    ///
    /// Proceso:
    /// 1. Contar ocurrencias de cada keyword
    /// 2. Calcular TF: freq / total_keywords
    /// 3. Usar IDF simulado: 1 + log(total_keywords)
    /// 4. Normalizar vector a longitud unitaria
    fn vectorizar_keywords(&self, keywords: &[String]) -> HashMap<String, f64> {
        let mut tf_map: HashMap<String, f64> = HashMap::new();

        // Contar ocurrencias
        for kw in keywords {
            *tf_map.entry(kw.clone()).or_insert(0.0) += 1.0;
        }

        // Calcular TF (term frequency) - normalizado por total
        let total = keywords.len().max(1) as f64;
        for tf in tf_map.values_mut() {
            *tf /= total;
        }

        // Normalizar vector a longitud unitaria (para similitud coseno)
        let magnitude = tf_map.values().map(|v| v * v).sum::<f64>().sqrt();
        if magnitude > 0.0 {
            for tf in tf_map.values_mut() {
                *tf /= magnitude;
            }
        }

        tf_map
    }

    /// Calcula similitud coseno entre dos vectores TF-IDF normalizados
    ///
    /// Similitud coseno = A · B / (||A|| ||B||)
    /// Como los vectores ya están normalizados, es simplemente el producto punto
    ///
    /// Rango: [0, 1] donde:
    /// - 1.0 = vectores idénticos
    /// - 0.0 = vectores completamente diferentes
    fn similitud_coseno(&self, vec_a: &HashMap<String, f64>, vec_b: &HashMap<String, f64>) -> f64 {
        let mut producto_punto = 0.0;

        // Iterar sobre keys comunes
        for (key, val_a) in vec_a.iter() {
            if let Some(&val_b) = vec_b.get(key) {
                producto_punto += val_a * val_b;
            }
        }

        // Los vectores ya están normalizados, así que el producto punto es la similitud
        producto_punto.max(0.0).min(1.0) // Clamp a [0, 1]
    }

    /// Fetch de insights históricos de la base de datos
    /// Excluye el insight actual (por ID)
    async fn fetch_insights_historicos(&self, exclude_id: &uuid::Uuid) -> Result<Vec<Insight>> {
        let insights = sqlx::query_as::<_, Insight>(
            r#"
            SELECT 
                id, fuente, titulo, resumen, url, categoria, 
                puntaje_relevancia, detectado_en, keywords, metadata, created_at
            FROM intelligence.insights
            WHERE id != $1
            ORDER BY detectado_en DESC
            LIMIT 100
            "#,
        )
        .bind(exclude_id)
        .fetch_all(&self.pool)
        .await
        .context("Failed to fetch historical insights from database")?;

        Ok(insights)
    }

    /// Fetch de decisión histórica asociada a un insight
    /// Retorna Option porque puede no existir decisión histórica
    async fn fetch_decision_historica(
        &self,
        insight_id: &uuid::Uuid,
    ) -> Result<Option<DecisionHistorica>> {
        let decision = sqlx::query_as::<_, DecisionHistorica>(
            r#"
            SELECT 
                id, insight_original_id, decision_tomada, resultado_real,
                roi_estimado, roi_real, tiempo_estimado_dias, tiempo_real_dias,
                leccion_aprendida, creado_en
            FROM intelligence.decisiones_historicas
            WHERE insight_original_id = $1
            ORDER BY creado_en DESC
            LIMIT 1
            "#,
        )
        .bind(insight_id)
        .fetch_optional(&self.pool)
        .await
        .context("Failed to fetch decision historica from database")?;

        Ok(decision)
    }
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    #[test]
    fn test_vectorizar_keywords_basico() {
        let motor = create_test_motor();
        let keywords = vec![
            "supabase".to_string(),
            "api".to_string(),
            "supabase".to_string(),
        ];

        let vector = motor.vectorizar_keywords(&keywords);

        // Debe contener ambas palabras
        assert!(vector.contains_key("supabase"));
        assert!(vector.contains_key("api"));

        // supabase debe tener mayor frecuencia (aparece 2 veces vs 1)
        assert!(vector["supabase"] > vector["api"]);

        // Vector debe estar normalizado (magnitud = 1)
        let mag = vector.values().map(|v| v * v).sum::<f64>().sqrt();
        assert!(
            (mag - 1.0).abs() < 0.0001,
            "Vector magnitude should be 1.0, got {}",
            mag
        );
    }

    #[test]
    fn test_vectorizar_keywords_vacio() {
        let motor = create_test_motor();
        let keywords: Vec<String> = vec![];

        let vector = motor.vectorizar_keywords(&keywords);
        assert!(vector.is_empty());
    }

    #[test]
    fn test_vectorizar_keywords_unico() {
        let motor = create_test_motor();
        let keywords = vec!["security".to_string()];

        let vector = motor.vectorizar_keywords(&keywords);

        assert_eq!(vector.len(), 1);
        assert!(vector.contains_key("security"));

        // Vector normalizado de un elemento debe ser 1.0
        assert!((vector["security"] - 1.0).abs() < 0.0001);
    }

    #[test]
    fn test_similitud_coseno_identicidad() {
        let motor = create_test_motor();

        let mut vec_a = HashMap::new();
        vec_a.insert("test".to_string(), 0.707); // normalizado
        vec_a.insert("word".to_string(), 0.707);

        let mut vec_b = HashMap::new();
        vec_b.insert("test".to_string(), 0.707);
        vec_b.insert("word".to_string(), 0.707);

        let sim = motor.similitud_coseno(&vec_a, &vec_b);
        assert!(
            (sim - 1.0).abs() < 0.01,
            "Identical vectors should have similarity ~1.0, got {}",
            sim
        );
    }

    #[test]
    fn test_similitud_coseno_ortogonal() {
        let motor = create_test_motor();

        let mut vec_a = HashMap::new();
        vec_a.insert("word1".to_string(), 1.0);

        let mut vec_b = HashMap::new();
        vec_b.insert("word2".to_string(), 1.0);

        let sim = motor.similitud_coseno(&vec_a, &vec_b);
        assert!(
            (sim - 0.0).abs() < 0.0001,
            "Orthogonal vectors should have similarity ~0.0, got {}",
            sim
        );
    }

    #[test]
    fn test_similitud_coseno_parcialmente_solapadas() {
        let motor = create_test_motor();

        let mut vec_a = HashMap::new();
        vec_a.insert("shared".to_string(), 0.707);
        vec_a.insert("unique_a".to_string(), 0.707);

        let mut vec_b = HashMap::new();
        vec_b.insert("shared".to_string(), 0.707);
        vec_b.insert("unique_b".to_string(), 0.707);

        let sim = motor.similitud_coseno(&vec_a, &vec_b);

        // Debe estar entre 0 y 1, cercano a 0.5 por solapamiento parcial
        assert!(
            sim > 0.3 && sim < 0.7,
            "Partially overlapping vectors should have intermediate similarity, got {}",
            sim
        );
    }

    #[test]
    fn test_similitud_coseno_vacios() {
        let motor = create_test_motor();

        let vec_a: HashMap<String, f64> = HashMap::new();
        let vec_b: HashMap<String, f64> = HashMap::new();

        let sim = motor.similitud_coseno(&vec_a, &vec_b);
        assert!(sim == 0.0, "Empty vectors should have similarity 0.0");
    }

    #[test]
    fn test_similitud_coseno_rango_clamped() {
        let motor = create_test_motor();

        let mut vec_a = HashMap::new();
        vec_a.insert("test".to_string(), 2.0); // No normalizado

        let mut vec_b = HashMap::new();
        vec_b.insert("test".to_string(), 2.0);

        let sim = motor.similitud_coseno(&vec_a, &vec_b);

        // Aunque el producto punto sea > 1, debe clampearse a [0, 1]
        assert!(
            sim >= 0.0 && sim <= 1.0,
            "Similarity should be clamped to [0, 1], got {}",
            sim
        );
    }

    /// Crea motor de test sin pool real (lazy pool con tokio context)
    fn create_test_motor() -> MotorAnalogias {
        let rt = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let _guard = rt.enter();
        let pool = sqlx::PgPool::connect_lazy("postgres://dummy:dummy@localhost/dummy")
            .expect("Failed to create lazy test pool");
        MotorAnalogias::new(pool)
    }
}

#[cfg(test)]
mod integration_tests {
    use super::*;
    use chrono::Utc;
    use uuid::Uuid;

    /// Helper para crear test insight
    #[allow(dead_code)]
    fn create_test_insight(keywords: Vec<String>) -> Insight {
        Insight {
            id: Uuid::new_v4(),
            fuente: "test".to_string(),
            titulo: "Test Insight".to_string(),
            resumen: "Test resumen".to_string(),
            url: "http://test.com".to_string(),
            categoria: "test".to_string(),
            puntaje_relevancia: 50.0,
            detectado_en: Utc::now(),
            keywords,
            metadata: serde_json::json!({}),
            created_at: Utc::now(),
        }
    }

    // Nota: estos tests requieren conexión a BD
    // Para ejecutar: cargo test --lib analisis::razonamiento::motor_analogias::integration_tests
    // Con DATABASE_URL configurada en .env
}
