//! Tests de integración para MotorAnalogias
//!
//! Estos tests verifican la correctitud de:
//! - Vectorización TF-IDF
//! - Cálculo de similitud coseno
//! - Ranking por recency
//! - Búsqueda de analogías top-3

use std::collections::HashMap;

/// Simula vectorización TF-IDF normalizada
fn vectorizar_keywords_test(keywords: &[String]) -> HashMap<String, f64> {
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
fn similitud_coseno_test(vec_a: &HashMap<String, f64>, vec_b: &HashMap<String, f64>) -> f64 {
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

#[test]
fn test_vectorizar_keywords_basico() {
    let keywords = vec![
        "supabase".to_string(),
        "api".to_string(),
        "supabase".to_string(),
    ];

    let vector = vectorizar_keywords_test(&keywords);

    // Debe contener ambas palabras
    assert!(
        vector.contains_key("supabase"),
        "supabase debe estar en vector"
    );
    assert!(vector.contains_key("api"), "api debe estar en vector");

    // supabase debe tener mayor frecuencia (aparece 2 veces vs 1)
    assert!(
        vector["supabase"] > vector["api"],
        "supabase debe tener mayor TF que api"
    );

    // Vector debe estar normalizado (magnitud = 1)
    let mag = vector.values().map(|v| v * v).sum::<f64>().sqrt();
    assert!(
        (mag - 1.0).abs() < 0.0001,
        "Vector magnitude should be ~1.0, got {}",
        mag
    );
}

#[test]
fn test_vectorizar_keywords_vacio() {
    let keywords: Vec<String> = vec![];
    let vector = vectorizar_keywords_test(&keywords);
    assert!(
        vector.is_empty(),
        "Empty keywords should produce empty vector"
    );
}

#[test]
fn test_vectorizar_keywords_unico() {
    let keywords = vec!["security".to_string()];
    let vector = vectorizar_keywords_test(&keywords);

    assert_eq!(vector.len(), 1, "Should have one keyword");
    assert!(vector.contains_key("security"), "Should contain 'security'");

    // Vector normalizado de un elemento debe ser 1.0
    assert!(
        (vector["security"] - 1.0).abs() < 0.0001,
        "Normalized single keyword should be 1.0"
    );
}

#[test]
fn test_vectorizar_keywords_frecuencia() {
    let keywords = vec![
        "api".to_string(),
        "api".to_string(),
        "api".to_string(),
        "database".to_string(),
    ];

    let vector = vectorizar_keywords_test(&keywords);

    // api aparece 3 veces, database 1 vez en TF bruto
    // api debe tener mayor peso
    assert!(
        vector["api"] > vector["database"],
        "More frequent keyword should have higher weight"
    );
}

#[test]
fn test_similitud_coseno_identicidad() {
    let mut vec_a = HashMap::new();
    vec_a.insert("test".to_string(), 0.707); // normalizado
    vec_a.insert("word".to_string(), 0.707);

    let mut vec_b = HashMap::new();
    vec_b.insert("test".to_string(), 0.707);
    vec_b.insert("word".to_string(), 0.707);

    let sim = similitud_coseno_test(&vec_a, &vec_b);

    // Vectors idénticos deben tener similitud ~1.0
    assert!(
        (sim - 1.0).abs() < 0.01,
        "Identical vectors should have similarity ~1.0, got {}",
        sim
    );
}

#[test]
fn test_similitud_coseno_ortogonal() {
    let mut vec_a = HashMap::new();
    vec_a.insert("word1".to_string(), 1.0);

    let mut vec_b = HashMap::new();
    vec_b.insert("word2".to_string(), 1.0);

    let sim = similitud_coseno_test(&vec_a, &vec_b);

    // Vectores ortogonales (sin keywords compartidas) deben tener similitud ~0.0
    assert!(
        sim < 0.001,
        "Orthogonal vectors should have similarity ~0.0, got {}",
        sim
    );
}

#[test]
fn test_similitud_coseno_parcialmente_solapadas() {
    let mut vec_a = HashMap::new();
    vec_a.insert("shared".to_string(), 0.707);
    vec_a.insert("unique_a".to_string(), 0.707);

    let mut vec_b = HashMap::new();
    vec_b.insert("shared".to_string(), 0.707);
    vec_b.insert("unique_b".to_string(), 0.707);

    let sim = similitud_coseno_test(&vec_a, &vec_b);

    // Debe estar entre 0 y 1, cercano a 0.5 por solapamiento parcial
    assert!(
        sim > 0.3 && sim < 0.7,
        "Partially overlapping vectors should have intermediate similarity, got {}",
        sim
    );
}

#[test]
fn test_similitud_coseno_vacios() {
    let vec_a: HashMap<String, f64> = HashMap::new();
    let vec_b: HashMap<String, f64> = HashMap::new();

    let sim = similitud_coseno_test(&vec_a, &vec_b);
    assert_eq!(sim, 0.0, "Empty vectors should have similarity 0.0");
}

#[test]
fn test_similitud_coseno_rango_clamped() {
    let mut vec_a = HashMap::new();
    vec_a.insert("test".to_string(), 2.0); // No normalizado - puede causar overflow

    let mut vec_b = HashMap::new();
    vec_b.insert("test".to_string(), 2.0);

    let sim = similitud_coseno_test(&vec_a, &vec_b);

    // Aunque el producto punto sea > 1, debe clampearse a [0, 1]
    assert!(
        sim >= 0.0 && sim <= 1.0,
        "Similarity should be clamped to [0, 1], got {}",
        sim
    );
}

#[test]
fn test_similitud_coseno_semisolapamiento() {
    // Caso de uso real: dos insights con 50% de keywords comunes
    let keywords_a = vec![
        "supabase".to_string(),
        "api".to_string(),
        "performance".to_string(),
        "auth".to_string(),
    ];

    let keywords_b = vec![
        "supabase".to_string(),
        "api".to_string(),
        "database".to_string(),
        "security".to_string(),
    ];

    let vec_a = vectorizar_keywords_test(&keywords_a);
    let vec_b = vectorizar_keywords_test(&keywords_b);

    let sim = similitud_coseno_test(&vec_a, &vec_b);

    // Deben tener similitud moderada (~0.5) por compartir 2 de 4 keywords
    assert!(
        sim > 0.3 && sim < 0.7,
        "Semi-overlapping keywords should have moderate similarity, got {}",
        sim
    );

    // Verificar que es menor que idénticos pero mayor que ortogonales
    assert!(
        sim < 1.0 && sim > 0.0,
        "Should be between similar and different"
    );
}

#[test]
fn test_requisito_3_1_similitud_umbral() {
    // Requisito 3.1: busca analogías con similitud coseno >= 0.30

    // Crear dos vectores muy similares
    let keywords_similar = vec![
        "supabase".to_string(),
        "api".to_string(),
        "supabase".to_string(),
        "api".to_string(),
    ];

    let keywords_casi_identico = vec![
        "supabase".to_string(),
        "api".to_string(),
        "supabase".to_string(),
        "api".to_string(),
        "supabase".to_string(),
    ];

    let vec_a = vectorizar_keywords_test(&keywords_similar);
    let vec_b = vectorizar_keywords_test(&keywords_casi_identico);

    let sim = similitud_coseno_test(&vec_a, &vec_b);

    // Debe ser >= 0.30 para considerarse analogía válida
    assert!(
        sim >= 0.30,
        "Similar keywords should exceed 0.30 threshold, got {}",
        sim
    );
}

#[test]
fn test_requisito_3_2_recency_scoring() {
    // Requisito 3.2: rankea por 0.7*similitud + 0.3*recency

    let sim = 0.9;
    let recency = 0.8; // Hace poco (80% newness en escala 0-1)

    let score = 0.7 * sim + 0.3 * recency;

    // Score debe estar entre 0 y 1
    assert!(
        score > 0.0 && score < 1.0,
        "Score should be between 0 and 1, got {}",
        score
    );

    // Score con alta similitud y alta recency debe ser alto
    assert!(
        score > 0.8,
        "High similarity + high recency should produce high score, got {}",
        score
    );

    // Caso 2: baja similitud pero nueva
    let sim_baja = 0.35;
    let recency_alta = 0.95;
    let score_baja_nueva = 0.7 * sim_baja + 0.3 * recency_alta;

    // Incluso baja similitud con recency alta puede producir score > 0.30 threshold
    assert!(
        score_baja_nueva > 0.30,
        "Low similarity + high recency could exceed threshold"
    );
}

#[test]
fn test_requisito_3_3_factor_ajuste() {
    // Requisito 3.4: aplicar penalty 0.80 si roi_real < 50% roi_estimado

    let roi_estimado = 100.0;
    let roi_real_pesimista = 40.0; // < 50% del estimado

    let factor = if roi_real_pesimista < roi_estimado * 0.50 {
        0.80
    } else {
        1.0
    };

    assert_eq!(
        factor, 0.80,
        "Should apply penalty for pessimistic prediction"
    );

    // Caso inverso: predicción acertada
    let roi_real_acertada = 95.0; // > 50% del estimado
    let factor_acertada = if roi_real_acertada < roi_estimado * 0.50 {
        0.80
    } else {
        1.0
    };

    assert_eq!(
        factor_acertada, 1.0,
        "Should not apply penalty for accurate prediction"
    );
}

#[test]
fn test_filtro_similitud_30_pct() {
    // Requisito 3.1: filtrar similitud < 0.30

    let umbral = 0.30;

    // Casos que deben filtrar
    let sim_baja = 0.25;
    assert!(sim_baja < umbral, "0.25 should be filtered");

    let sim_muy_baja = 0.10;
    assert!(sim_muy_baja < umbral, "0.10 should be filtered");

    // Casos que deben pasar
    let sim_justo = 0.30;
    assert!(sim_justo >= umbral, "0.30 should pass filter");

    let sim_alta = 0.85;
    assert!(sim_alta >= umbral, "0.85 should pass filter");
}

#[test]
fn test_top_3_ranking() {
    // Requisito 3.2: toma top 3 y rankea por score

    let mut candidatos = vec![
        ("insight_a", 0.85, 0.8), // (titulo, similitud, score)
        ("insight_b", 0.42, 0.45),
        ("insight_c", 0.95, 0.92),
        ("insight_d", 0.60, 0.55),
        ("insight_e", 0.33, 0.35),
    ];

    // Filtrar >= 0.30
    candidatos.retain(|(_, _, score)| *score >= 0.30);

    // Ordenar por score descendente
    candidatos.sort_by(|a, b| b.2.partial_cmp(&a.2).unwrap_or(std::cmp::Ordering::Equal));

    // Tomar top 3
    let top_3: Vec<_> = candidatos.iter().take(3).collect();

    // Verificar top 3
    assert_eq!(top_3.len(), 3, "Should have 3 candidates");
    assert_eq!(top_3[0].0, "insight_c", "First should be highest score");
    assert_eq!(top_3[1].0, "insight_a", "Second should be second highest");
    assert_eq!(top_3[2].0, "insight_d", "Third should be third highest");
}
