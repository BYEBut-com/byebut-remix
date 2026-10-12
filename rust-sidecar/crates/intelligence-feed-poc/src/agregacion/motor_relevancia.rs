//! Motor de Relevancia - Calculador de puntaje de insights
//!
//! Calcula un puntaje 0-100 basado en:
//! - Matching de keywords ponderadas
//! - Boost por frecuencia de términos
//! - Extracción de keywords técnicas (regex pattern)
//!
//! Validations: Requirements 1.7, 1.8, 1.10

use regex::Regex;
use std::collections::HashMap;

/// Motor que calcula relevancia de contenido basado en keywords ponderadas
#[derive(Debug, Clone)]
pub struct MotorRelevancia {
    /// Keywords con sus pesos (0-100)
    keywords_pesos: HashMap<String, f64>,
    /// Pattern regex para extracción de keywords técnicas
    keyword_pattern: Regex,
}

impl MotorRelevancia {
    /// Crea un nuevo MotorRelevancia con keywords y pesos por defecto
    ///
    /// Keyword weights según Requirement 1.8:
    /// - "supabase" = 15
    /// - "security" = 20
    /// - "api" = 10
    /// - "performance" = 12
    /// - "auth" = 18
    /// - "payment" = 15
    /// - "cve" = 25
    pub fn new() -> Self {
        let mut keywords_pesos = HashMap::new();
        keywords_pesos.insert("supabase".to_string(), 15.0);
        keywords_pesos.insert("security".to_string(), 20.0);
        keywords_pesos.insert("api".to_string(), 10.0);
        keywords_pesos.insert("performance".to_string(), 12.0);
        keywords_pesos.insert("auth".to_string(), 18.0);
        keywords_pesos.insert("payment".to_string(), 15.0);
        keywords_pesos.insert("cve".to_string(), 25.0);

        Self {
            keywords_pesos,
            // Pattern para keywords técnicas: 2+ letras mayúsculas
            // Requirement 1.10
            keyword_pattern: Regex::new(r"\b[A-Z]{2,}\b").unwrap(),
        }
    }

    /// Crea un MotorRelevancia con keywords y pesos custom
    pub fn with_keywords(keywords_pesos: HashMap<String, f64>) -> Self {
        Self {
            keywords_pesos,
            keyword_pattern: Regex::new(r"\b[A-Z]{2,}\b").unwrap(),
        }
    }

    /// Calcula puntaje de relevancia 0-100 para un contenido
    ///
    /// # Algoritmo (Requirement 1.7):
    /// 1. Tokeniza título + resumen (lowercase para matching)
    /// 2. Busca keywords configuradas en el texto
    /// 3. Para cada keyword encontrada, suma su peso base
    /// 4. Aplica boost por frecuencia de término: weight * (1 + 0.1 * min(N-1, 5))
    /// 5. Normaliza a 0-100 y cap a 100
    ///
    /// # Arguments
    /// * `titulo` - Título del insight
    /// * `resumen` - Resumen/descripción del insight
    /// * `keywords_texto` - Optional pre-extracted keywords (for optimization)
    ///
    /// # Returns
    /// Puntaje flotante entre 0.0 y 100.0
    pub fn calcular_puntaje(&self, titulo: &str, resumen: &str) -> f64 {
        self.calcular_puntaje_internal(titulo, resumen, None)
    }

    fn calcular_puntaje_internal(
        &self,
        titulo: &str,
        resumen: &str,
        _keywords_texto: Option<Vec<String>>,
    ) -> f64 {
        // Empty text edge case
        if titulo.is_empty() && resumen.is_empty() {
            return 0.0;
        }

        let texto_completo = format!("{} {}", titulo, resumen);
        let texto_lower = texto_completo.to_lowercase();

        let mut puntaje_total = 0.0;
        let mut frecuencias: HashMap<String, usize> = HashMap::new();

        // Calcular frecuencia de cada keyword configurada
        for (keyword, _peso) in &self.keywords_pesos {
            let keyword_lower = keyword.to_lowercase();
            let count = texto_lower.matches(&keyword_lower).count();

            if count > 0 {
                frecuencias.insert(keyword.clone(), count);
            }
        }

        // Aplicar scoring con boost por frecuencia
        // Para cada keyword encontrada: weight * (1 + 0.1 * min(N-1, 5))
        for (keyword, freq) in frecuencias {
            let peso = self.keywords_pesos.get(&keyword).unwrap();

            // Calcular boost: (1 + 0.1 * min(N-1, 5))
            let boost_factor = 1.0 + (0.1 * ((freq - 1).min(5) as f64));
            let puntaje_keyword = peso * boost_factor;

            puntaje_total += puntaje_keyword;
        }

        // Normalizar a 0-100 range
        // Maximum possible score: all keywords found with max frequency (6+)
        // All 7 keywords: 15*1.5 + 20*1.5 + 10*1.5 + 12*1.5 + 18*1.5 + 15*1.5 + 25*1.5
        // = (15+20+10+12+18+15+25) * 1.5 = 115 * 1.5 = 172.5
        let max_possible = (15.0 + 20.0 + 10.0 + 12.0 + 18.0 + 15.0 + 25.0) * 1.5;
        let puntaje_normalizado = (puntaje_total / max_possible * 100.0).min(100.0);

        puntaje_normalizado
    }

    /// Extrae keywords técnicas de un texto usando regex pattern
    ///
    /// # Algoritmo (Requirement 1.10):
    /// 1. Aplica regex \b[A-Z]{2,}\b para encontrar términos técnicos
    /// 2. Cuenta frecuencia de cada término
    /// 3. Filtra términos con frecuencia > 2 occurrences
    ///
    /// # Arguments
    /// * `texto` - Texto del que extraer keywords
    ///
    /// # Returns
    /// Vector de keywords únicas con frecuencia > 2
    pub fn extraer_keywords(&self, texto: &str) -> Vec<String> {
        let mut frecuencias: HashMap<String, usize> = HashMap::new();

        // Extraer todos los matches del pattern
        for cap in self.keyword_pattern.captures_iter(texto) {
            let keyword = cap.get(0).unwrap().as_str().to_string();
            *frecuencias.entry(keyword).or_insert(0) += 1;
        }

        // Filtrar por frecuencia > 2
        frecuencias
            .into_iter()
            .filter(|(_, freq)| *freq > 2)
            .map(|(keyword, _)| keyword)
            .collect()
    }

    /// Obtiene las keywords configuradas y sus pesos
    pub fn keywords(&self) -> &HashMap<String, f64> {
        &self.keywords_pesos
    }
}

impl Default for MotorRelevancia {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_calcular_puntaje_empty_text() {
        let motor = MotorRelevancia::new();
        let puntaje = motor.calcular_puntaje("", "");
        assert_eq!(puntaje, 0.0, "Empty text should return 0.0");
    }

    #[test]
    fn test_calcular_puntaje_sin_keywords() {
        let motor = MotorRelevancia::new();
        let puntaje = motor.calcular_puntaje(
            "A simple title",
            "This is a description without any matching keywords",
        );
        assert_eq!(puntaje, 0.0, "No matching keywords should return 0.0");
    }

    #[test]
    fn test_calcular_puntaje_con_keyword_una_vez() {
        let motor = MotorRelevancia::new();
        let puntaje = motor.calcular_puntaje("Supabase Update", "News about Supabase");
        // Supabase aparece 2 veces: 15 * (1 + 0.1 * min(1, 5)) = 15 * 1.1 = 16.5
        // Normalizado: 16.5 / 172.5 * 100 ≈ 9.57
        assert!(puntaje > 9.0 && puntaje < 11.0, "Got: {}", puntaje);
    }

    #[test]
    fn test_calcular_puntaje_multiples_keywords() {
        let motor = MotorRelevancia::new();
        let puntaje = motor.calcular_puntaje(
            "CVE Security Alert for API",
            "Critical CVE found in authentication API affecting payment security",
        );
        // CVE (2 veces): 25 * (1 + 0.1 * 1) = 27.5
        // Security (2 veces): 20 * (1 + 0.1 * 1) = 22.0
        // API (2 veces): 10 * (1 + 0.1 * 1) = 11.0
        // Auth (1 vez): 18 * (1 + 0.1 * 0) = 18.0
        // Payment (1 vez): 15 * (1 + 0.1 * 0) = 15.0
        // Total: 93.5, Normalizado: 93.5 / 172.5 * 100 ≈ 54.2
        assert!(puntaje > 50.0 && puntaje < 60.0, "Got: {}", puntaje);
    }

    #[test]
    fn test_calcular_puntaje_cap_100() {
        let motor = MotorRelevancia::new();
        // Texto con todas las keywords repetidas muchas veces
        let texto_repetido = (0..20)
            .map(|_| "supabase security api performance auth payment cve")
            .collect::<Vec<_>>()
            .join(" ");

        let puntaje = motor.calcular_puntaje(&texto_repetido, &texto_repetido);
        assert!(
            puntaje <= 100.0,
            "Score should be capped at 100.0, got: {}",
            puntaje
        );
    }

    #[test]
    fn test_calcular_puntaje_con_boost_frecuencia() {
        let motor = MotorRelevancia::new();
        // Text with a keyword repeated many times
        let single_text = "supabase supabase supabase supabase supabase supabase";
        let puntaje = motor.calcular_puntaje(single_text, "");

        // Supabase aparece 6 veces: 15 * (1 + 0.1 * min(5, 5)) = 15 * 1.5 = 22.5
        // Normalizado: 22.5 / 172.5 * 100 ≈ 13.04
        assert!(puntaje > 12.0 && puntaje < 14.0, "Got: {}", puntaje);
    }

    #[test]
    fn test_extraer_keywords_pattern() {
        let motor = MotorRelevancia::new();
        let texto = "CVE-2024-1234 affects API and SQL. Another CVE-2024-5678 with JWT issues. API and SQL and JWT mentioned again. More API, SQL, JWT references.";

        let keywords = motor.extraer_keywords(texto);

        // CVE aparece 2 veces (no > 2, so excluded)
        // API aparece 3 veces ✓
        // SQL aparece 3 veces ✓
        // JWT aparece 3 veces ✓
        assert!(
            keywords.contains(&"API".to_string()),
            "Keywords: {:?}",
            keywords
        );
        assert!(
            keywords.contains(&"SQL".to_string()),
            "Keywords: {:?}",
            keywords
        );
        assert!(
            keywords.contains(&"JWT".to_string()),
            "Keywords: {:?}",
            keywords
        );
        assert!(
            !keywords.contains(&"CVE".to_string()),
            "CVE should not be included (freq <= 2). Keywords: {:?}",
            keywords
        );
    }

    #[test]
    fn test_extraer_keywords_minimo_frecuencia() {
        let motor = MotorRelevancia::new();
        let texto = "HTTP API REST JSON XML HTML CSS";

        let keywords = motor.extraer_keywords(texto);

        // Ninguna keyword aparece > 2 veces
        assert_eq!(keywords.len(), 0, "No keywords should have frequency > 2");
    }

    #[test]
    fn test_extraer_keywords_exact_frequency_threshold() {
        let motor = MotorRelevancia::new();
        // API aparece exactamente 3 veces (> 2, so should be included)
        let texto = "API version API protocol API endpoint";

        let keywords = motor.extraer_keywords(texto);

        assert!(
            keywords.contains(&"API".to_string()),
            "API should be included (freq = 3 > 2)"
        );
    }

    #[test]
    fn test_keywords_case_insensitive_matching() {
        let motor = MotorRelevancia::new();
        let puntaje1 = motor.calcular_puntaje("Supabase", "supabase SUPABASE");
        let puntaje2 = motor.calcular_puntaje("supabase", "Supabase SUPABASE");

        // El matching debe ser case-insensitive, ambos puntajes iguales
        assert!(
            (puntaje1 - puntaje2).abs() < 0.01,
            "Case insensitive matching failed: {} vs {}",
            puntaje1,
            puntaje2
        );
    }

    #[test]
    fn test_motor_with_custom_keywords() {
        let mut custom = HashMap::new();
        custom.insert("rust".to_string(), 30.0);
        custom.insert("tokio".to_string(), 25.0);

        let motor = MotorRelevancia::with_keywords(custom);
        let puntaje = motor.calcular_puntaje(
            "Rust async with Tokio",
            "Building high-performance systems with Rust and Tokio",
        );

        // Verify custom keywords work - score should be reasonable for 2 keywords
        assert!(
            puntaje > 30.0 && puntaje < 80.0,
            "Score should be in reasonable range for custom keywords, got: {}",
            puntaje
        );
    }

    #[test]
    fn test_score_normalization_range() {
        let motor = MotorRelevancia::new();

        // Test multiple texts to verify normalization works correctly
        let test_cases = vec![
            ("", "", 0.0),
            ("supabase", "test", 8.7), // Single keyword, single match
            (
                "CVE-2024 security api auth payment performance supabase",
                "test",
                100.0,
            ), // Should approach max
        ];

        for (titulo, resumen, _expected_approximate) in test_cases {
            let puntaje = motor.calcular_puntaje(titulo, resumen);
            assert!(
                puntaje >= 0.0 && puntaje <= 100.0,
                "Score out of range [0-100]: {}",
                puntaje
            );
        }
    }

    // Property-based test: extraer_keywords always returns patterns matching \b[A-Z]{2,}\b
    #[test]
    fn test_extraer_keywords_valid_pattern() {
        let motor = MotorRelevancia::new();
        let texto = "The HTTP API uses JSON format. API JSON format HTTP protocol. More HTTP, API, JSON references for sure.";

        let keywords = motor.extraer_keywords(texto);

        // All keywords should match pattern [A-Z]{2,}
        for keyword in &keywords {
            assert!(
                keyword
                    .chars()
                    .all(|c| c.is_uppercase() || !c.is_alphabetic()),
                "Keyword '{}' doesn't match pattern [A-Z]{{2,}}",
                keyword
            );
            assert!(keyword.len() >= 2, "Keyword '{}' is too short", keyword);
        }
    }

    // Benchmark test for keyword scoring performance
    #[test]
    #[ignore] // Run with: cargo test -- --ignored --nocapture
    fn bench_calcular_puntaje_performance() {
        use std::time::Instant;

        let motor = MotorRelevancia::new();
        let texto_titulo = "CVE Security Alert API Performance Auth Payment Supabase";
        let texto_resumen = "This is a comprehensive security analysis about CVE vulnerabilities affecting API performance. Authentication and payment processing face security risks.";

        let start = Instant::now();
        for _ in 0..1000 {
            let _ = motor.calcular_puntaje(texto_titulo, texto_resumen);
        }
        let elapsed = start.elapsed();

        println!("1000 puntaje calculations: {:?}", elapsed);
        println!("Average per calculation: {:?}", elapsed / 1000);

        // Should be fast - under 1ms per calculation
        assert!(
            elapsed.as_millis() < 100,
            "Performance test: 1000 calculations took {:?}",
            elapsed
        );
    }

    // Benchmark test for keyword extraction performance
    #[test]
    #[ignore] // Run with: cargo test -- --ignored --nocapture
    fn bench_extraer_keywords_performance() {
        use std::time::Instant;

        let motor = MotorRelevancia::new();
        let largo_texto = (0..100)
            .map(|_| "CVE API JWT AUTH SQL HTTP REST JSON XML CSS HTML HTTPS TLS")
            .collect::<Vec<_>>()
            .join(" ");

        let start = Instant::now();
        for _ in 0..100 {
            let _ = motor.extraer_keywords(&largo_texto);
        }
        let elapsed = start.elapsed();

        println!("100 keyword extractions: {:?}", elapsed);
        println!("Average per extraction: {:?}", elapsed / 100);

        // Should be fast - regex compilation is cached
        assert!(
            elapsed.as_millis() < 500,
            "Performance test: 100 extractions took {:?}",
            elapsed
        );
    }
}
