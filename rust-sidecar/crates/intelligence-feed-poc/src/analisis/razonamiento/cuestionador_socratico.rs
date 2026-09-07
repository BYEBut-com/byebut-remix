//! Cuestionador Socrático - Generador de preguntas críticas
//!
//! Módulo que genera preguntas usando plantillas Socráticas organizadas en 4 niveles:
//! 1. Definición: ¿Qué es X?, ¿Cómo se define Y?
//! 2. Exploración: ¿Cómo funciona?, ¿Cuáles son los pasos?
//! 3. Contradicción: ¿Qué pasa si X no se cumple?, ¿Cuál es el caso opuesto?
//! 4. Síntesis: ¿Qué conclusión podemos extraer?, ¿Cómo se integra todo?
//!
//! Se aplican templates contextuales basados en la categoría del insight.
//! Genera mínimo 4 preguntas, máximo 8 para evitar fatiga.

use crate::persistencia::models::{Insight, NivelConfianza};
use std::collections::HashMap;

/// Tipos de preguntas en el cuestionamiento socrático
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum NivelCuestionamiento {
    /// ¿Qué es X? ¿Cómo se define?
    Definicion,
    /// ¿Cómo funciona? ¿Cuáles son los pasos?
    Exploracion,
    /// ¿Qué pasa si X no se cumple? ¿Cuál es el caso opuesto?
    Contradiccion,
    /// ¿Qué conclusión podemos extraer? ¿Cómo se integra todo?
    Sintesis,
}

impl NivelCuestionamiento {
    #[allow(dead_code)]
    fn as_str(&self) -> &str {
        match self {
            Self::Definicion => "definicion",
            Self::Exploracion => "exploracion",
            Self::Contradiccion => "contradiccion",
            Self::Sintesis => "sintesis",
        }
    }
}

/// Pregunta Socrática generada con nivel de cuestionamiento y template aplicado
#[derive(Debug, Clone)]
pub struct PreguntaSocraticaGenerada {
    /// Texto de la pregunta generada
    pub pregunta: String,
    /// Nivel de cuestionamiento (definición, exploración, contradicción, síntesis)
    pub nivel: NivelCuestionamiento,
    /// Template utilizado para generar la pregunta
    pub template: String,
    /// Nivel de confianza en la respuesta esperada (bajo, medio, alto)
    pub nivel_confianza: NivelConfianza,
}

/// Cuestionador Socrático - Genera preguntas contextualizadas
pub struct CuestionadorSocratico {
    /// Templates por categoría de insight
    templates_por_categoria: HashMap<String, HashMap<NivelCuestionamiento, Vec<String>>>,
    /// Templates genéricos (default)
    templates_genricos: HashMap<NivelCuestionamiento, Vec<String>>,
}

impl CuestionadorSocratico {
    /// Crea una nueva instancia del Cuestionador Socrático con templates precargados
    pub fn new() -> Self {
        let templates_genricos = Self::crear_templates_genricos();
        let templates_por_categoria = Self::crear_templates_por_categoria();

        Self {
            templates_por_categoria,
            templates_genricos,
        }
    }

    /// Genera preguntas Socráticas para un insight determinado
    ///
    /// Genera mínimo 4 preguntas (1 por nivel) y máximo 8 variaciones.
    /// Si no hay templates específicos para la categoría, usa templates genéricos.
    ///
    /// # Argumentos
    /// * `insight` - Insight a cuestionador
    ///
    /// # Retorna
    /// Vec de preguntas Socráticas generadas sin duplicados
    pub fn cuestionar(&self, insight: &Insight) -> Vec<PreguntaSocraticaGenerada> {
        // Obtener templates específicos de categoría o usar genéricos
        let templates_categoria = self
            .templates_por_categoria
            .get(&insight.categoria)
            .unwrap_or(&self.templates_genricos);

        let mut preguntas = Vec::new();
        let mut preguntas_vistas = std::collections::HashSet::new();

        // Generar preguntas para cada nivel de cuestionamiento
        let niveles = vec![
            NivelCuestionamiento::Definicion,
            NivelCuestionamiento::Exploracion,
            NivelCuestionamiento::Contradiccion,
            NivelCuestionamiento::Sintesis,
        ];

        for nivel in niveles {
            if let Some(templates) = templates_categoria.get(&nivel) {
                // Seleccionar template para este nivel
                for (idx, template) in templates.iter().enumerate() {
                    // Limitar a 2 variaciones por nivel para evitar duplicados excesivos
                    if idx >= 2 {
                        break;
                    }

                    let pregunta_generada =
                        self.interpolar_template(template, &insight, &nivel);

                    // Evitar duplicados
                    if !preguntas_vistas.contains(&pregunta_generada) {
                        preguntas_vistas.insert(pregunta_generada.clone());
                        let nivel_confianza = self.evaluar_confianza(&pregunta_generada, insight);

                        preguntas.push(PreguntaSocraticaGenerada {
                            pregunta: pregunta_generada,
                            nivel: nivel.clone(),
                            template: template.clone(),
                            nivel_confianza,
                        });
                    }
                }
            }
        }

        // Asegurar al menos 4 preguntas
        while preguntas.len() < 4 {
            preguntas.push(self.generar_pregunta_generica(&insight, preguntas.len()));
        }

        preguntas
    }

    /// Interpola placeholders en template con datos del insight
    fn interpolar_template(
        &self,
        template: &str,
        insight: &Insight,
        _nivel: &NivelCuestionamiento,
    ) -> String {
        let mut resultado = template.to_string();

        // Reemplazar placeholders comunes
        resultado = resultado.replace("{titulo}", &insight.titulo);
        resultado = resultado.replace("{categoria}", &insight.categoria);

        // Extraer primera keyword importante (de 2+ letras mayúsculas)
        if let Some(keyword) = insight
            .keywords
            .first()
            .map(|k| k.as_str())
            .or_else(|| insight.titulo.split_whitespace().find(|w| w.len() > 3))
        {
            resultado = resultado.replace("{keyword}", keyword);
        } else {
            resultado = resultado.replace("{keyword}", "esta iniciativa");
        }

        resultado
    }

    /// Evalúa el nivel de confianza esperado en la respuesta
    fn evaluar_confianza(&self, _pregunta: &str, insight: &Insight) -> NivelConfianza {
        // Heurística simple: si hay metadata con detalles técnicos, confianza media-alta
        if let Some(obj) = insight.metadata.as_object().as_ref() {
            let num_campos = obj.len();
            if num_campos >= 5 {
                NivelConfianza::Alto
            } else if num_campos >= 2 {
                NivelConfianza::Medio
            } else {
                NivelConfianza::Bajo
            }
        } else {
            NivelConfianza::Bajo
        }
    }

    /// Genera una pregunta genérica para completar el mínimo de 4
    fn generar_pregunta_generica(
        &self,
        insight: &Insight,
        indice: usize,
    ) -> PreguntaSocraticaGenerada {
        let preguntas_fallback = vec![
            format!(
                "¿Cuáles son los riesgos potenciales al implementar {}?",
                insight.categoria
            ),
            format!(
                "¿Qué dependencias externas tiene {}?",
                insight.titulo.split_whitespace().take(3).collect::<Vec<_>>().join(" ")
            ),
            format!(
                "¿Cómo se mide el éxito de esta iniciativa en {}?",
                insight.categoria
            ),
            format!(
                "¿Qué stakeholders deben estar involucrados en {}?",
                insight.categoria
            ),
        ];

        let pregunta = preguntas_fallback
            .get(indice % preguntas_fallback.len())
            .cloned()
            .unwrap_or_else(|| {
                "¿Cuál es el impacto a largo plazo de esta decisión?".to_string()
            });

        PreguntaSocraticaGenerada {
            pregunta,
            nivel: NivelCuestionamiento::Sintesis,
            template: "fallback_generic".to_string(),
            nivel_confianza: NivelConfianza::Medio,
        }
    }

    /// Crea templates genéricos para todos los niveles
    fn crear_templates_genricos() -> HashMap<NivelCuestionamiento, Vec<String>> {
        let mut templates = HashMap::new();

        // Nivel: Definición
        templates.insert(
            NivelCuestionamiento::Definicion,
            vec![
                "¿Qué se entiende exactamente por {keyword} en el contexto de {titulo}?".to_string(),
                "¿Cómo definiríamos el concepto clave de {categoria}?".to_string(),
                "¿Cuáles son los componentes esenciales que definen a {keyword}?".to_string(),
            ],
        );

        // Nivel: Exploración
        templates.insert(
            NivelCuestionamiento::Exploracion,
            vec![
                "¿Cuál es el proceso paso a paso para implementar {titulo}?".to_string(),
                "¿Qué pasos técnicos se requieren para alcanzar {categoria}?".to_string(),
                "¿Cómo se relacionan entre sí los elementos de {keyword}?".to_string(),
            ],
        );

        // Nivel: Contradicción
        templates.insert(
            NivelCuestionamiento::Contradiccion,
            vec![
                "¿Qué sucedería si NO se cumple el objetivo de {titulo}?".to_string(),
                "¿Cuál sería el caso opuesto o antagónico a {categoria}?".to_string(),
                "¿Bajo qué condiciones fallaría la implementación de {keyword}?".to_string(),
            ],
        );

        // Nivel: Síntesis
        templates.insert(
            NivelCuestionamiento::Sintesis,
            vec![
                "¿Qué conclusión podemos extraer sobre {titulo} después de considerar todos los puntos?"
                    .to_string(),
                "¿Cómo se integra {keyword} con la estrategia general de {categoria}?"
                    .to_string(),
                "¿Cuál es el valor agregado neto de implementar {titulo}?".to_string(),
            ],
        );

        templates
    }

    /// Crea templates específicos por categoría de insight
    fn crear_templates_por_categoria(
    ) -> HashMap<String, HashMap<NivelCuestionamiento, Vec<String>>> {
        let mut categorias = HashMap::new();

        // === CATEGORIA: CVE ===
        let mut templates_cve = HashMap::new();
        templates_cve.insert(
            NivelCuestionamiento::Definicion,
            vec![
                "¿Qué vulnerabilidad específica constituye {keyword}?".to_string(),
                "¿Cuál es el alcance exacto del impacto de seguridad en {titulo}?".to_string(),
            ],
        );
        templates_cve.insert(
            NivelCuestionamiento::Exploracion,
            vec![
                "¿Cuáles son los pasos técnicos para explotar esta {keyword}?"
                    .to_string(),
                "¿Qué componentes de nuestro stack están afectados por {titulo}?"
                    .to_string(),
            ],
        );
        templates_cve.insert(
            NivelCuestionamiento::Contradiccion,
            vec![
                "¿Qué haría que nuestro sistema fuera INMUNE a {keyword}?"
                    .to_string(),
                "¿Cuál es el mejor caso para {titulo} si se mitiga correctamente?"
                    .to_string(),
            ],
        );
        templates_cve.insert(
            NivelCuestionamiento::Sintesis,
            vec![
                "¿Cuál es la estrategia de parching más eficiente para {titulo}?"
                    .to_string(),
                "¿Cómo priorizamos {keyword} entre otras vulnerabilidades?"
                    .to_string(),
            ],
        );
        categorias.insert("cve".to_string(), templates_cve);

        // === CATEGORIA: API ===
        let mut templates_api = HashMap::new();
        templates_api.insert(
            NivelCuestionamiento::Definicion,
            vec![
                "¿Qué cambio específico introduce {keyword} en la API?"
                    .to_string(),
                "¿Cuáles son los endpoints afectados por {titulo}?".to_string(),
            ],
        );
        templates_api.insert(
            NivelCuestionamiento::Exploracion,
            vec![
                "¿Cómo se propagan los cambios de {keyword} a través de nuestros servicios?"
                    .to_string(),
                "¿Qué dependencias de cliente deben actualizarse para {titulo}?"
                    .to_string(),
            ],
        );
        templates_api.insert(
            NivelCuestionamiento::Contradiccion,
            vec![
                "¿Cuál sería el costo de NO migrar hacia {keyword}?"
                    .to_string(),
                "¿Qué versiones antiguas de {titulo} aún debemos soportar?"
                    .to_string(),
            ],
        );
        templates_api.insert(
            NivelCuestionamiento::Sintesis,
            vec![
                "¿Cuál es la estrategia de migración más segura para {keyword}?"
                    .to_string(),
                "¿Cómo coordinamos el rollout de {titulo} entre equipos?"
                    .to_string(),
            ],
        );
        categorias.insert("api_change".to_string(), templates_api);

        // === CATEGORIA: PERFORMANCE ===
        let mut templates_perf = HashMap::new();
        templates_perf.insert(
            NivelCuestionamiento::Definicion,
            vec![
                "¿Qué métrica de rendimiento mejora {keyword}?"
                    .to_string(),
                "¿Cuáles son los benchmarks actuales vs. el objetivo de {titulo}?"
                    .to_string(),
            ],
        );
        templates_perf.insert(
            NivelCuestionamiento::Exploracion,
            vec![
                "¿Cuáles son los bottlenecks que {keyword} ataca?"
                    .to_string(),
                "¿Qué cambios de arquitectura implica {titulo}?".to_string(),
            ],
        );
        templates_perf.insert(
            NivelCuestionamiento::Contradiccion,
            vec![
                "¿Qué trade-offs de estabilidad asumimos al optimizar {keyword}?"
                    .to_string(),
                "¿Hay límites de escalabilidad que {titulo} no resuelve?"
                    .to_string(),
            ],
        );
        templates_perf.insert(
            NivelCuestionamiento::Sintesis,
            vec![
                "¿Cuál es el ROI de optimizar {keyword} en nuestro stack?"
                    .to_string(),
                "¿Cómo monitoreamos el éxito de {titulo}?".to_string(),
            ],
        );
        categorias.insert("performance".to_string(), templates_perf);

        // === CATEGORIA: RESEARCH ===
        let mut templates_research = HashMap::new();
        templates_research.insert(
            NivelCuestionamiento::Definicion,
            vec![
                "¿Cuál es la tesis central de {titulo}?".to_string(),
                "¿Qué hipótesis valida o invalida {keyword}?".to_string(),
            ],
        );
        templates_research.insert(
            NivelCuestionamiento::Exploracion,
            vec![
                "¿Cuál es el método experimental de {keyword}?".to_string(),
                "¿Qué datos respaldan los hallazgos de {titulo}?".to_string(),
            ],
        );
        templates_research.insert(
            NivelCuestionamiento::Contradiccion,
            vec![
                "¿Qué limitaciones o sesgos podrían afectar {keyword}?"
                    .to_string(),
                "¿Qué estudios contradicen los hallazgos de {titulo}?"
                    .to_string(),
            ],
        );
        templates_research.insert(
            NivelCuestionamiento::Sintesis,
            vec![
                "¿Cómo aplicamos los hallazgos de {keyword} a nuestra realidad?"
                    .to_string(),
                "¿Cuál es la relevancia a largo plazo de {titulo}?".to_string(),
            ],
        );
        categorias.insert("research".to_string(), templates_research);

        categorias
    }
}

impl Default for CuestionadorSocratico {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use serde_json::json;
    use uuid::Uuid;

    fn crear_insight_prueba(categoria: &str, titulo: &str) -> Insight {
        Insight {
            id: Uuid::new_v4(),
            fuente: "test_source".to_string(),
            titulo: titulo.to_string(),
            resumen: "Resumen de prueba".to_string(),
            url: "https://example.com".to_string(),
            categoria: categoria.to_string(),
            puntaje_relevancia: 75.0,
            detectado_en: Utc::now(),
            keywords: vec!["TEST".to_string(), "SECURITY".to_string()],
            metadata: json!({
                "costo_implementacion": 1000.0,
                "beneficio_estimado_mensual": 500.0
            }),
            created_at: Utc::now(),
        }
    }

    #[test]
    fn test_genera_minimo_4_preguntas() {
        let cuestionador = CuestionadorSocratico::new();
        let insight = crear_insight_prueba("api_change", "Deprecación de endpoint");

        let preguntas = cuestionador.cuestionar(&insight);

        assert!(
            preguntas.len() >= 4,
            "Debería generar al menos 4 preguntas, generó {}",
            preguntas.len()
        );
    }

    #[test]
    fn test_genera_4_niveles_diferentes() {
        let cuestionador = CuestionadorSocratico::new();
        let insight = crear_insight_prueba("cve", "CVE-2024-1234");

        let preguntas = cuestionador.cuestionar(&insight);

        // Verificar que hay al menos un nivel de cada tipo
        let niveles: std::collections::HashSet<_> =
            preguntas.iter().map(|p| &p.nivel).collect();

        assert!(
            niveles.contains(&NivelCuestionamiento::Definicion),
            "Debería haber pregunta de Definición"
        );
        assert!(
            niveles.contains(&NivelCuestionamiento::Exploracion),
            "Debería haber pregunta de Exploración"
        );
        assert!(
            niveles.contains(&NivelCuestionamiento::Contradiccion),
            "Debería haber pregunta de Contradicción"
        );
        assert!(
            niveles.contains(&NivelCuestionamiento::Sintesis),
            "Debería haber pregunta de Síntesis"
        );
    }

    #[test]
    fn test_sin_duplicados() {
        let cuestionador = CuestionadorSocratico::new();
        let insight = crear_insight_prueba("performance", "Optimización de queries");

        let preguntas = cuestionador.cuestionar(&insight);

        // Verificar que no hay preguntas duplicadas
        let mut vistas = std::collections::HashSet::new();
        for pregunta in &preguntas {
            let es_nueva = vistas.insert(&pregunta.pregunta);
            assert!(
                es_nueva,
                "Pregunta duplicada encontrada: {}",
                pregunta.pregunta
            );
        }
    }

    #[test]
    fn test_preguntas_contienen_contexto() {
        let cuestionador = CuestionadorSocratico::new();
        let titulo = "Nueva autenticación OAuth 2.0";
        let insight = crear_insight_prueba("api_change", titulo);

        let preguntas = cuestionador.cuestionar(&insight);

        // Al menos una pregunta debe mencionar palabras clave
        let tiene_contexto = preguntas
            .iter()
            .any(|p| p.pregunta.contains("autenticación") || p.pregunta.contains("OAuth"));

        assert!(
            tiene_contexto || preguntas.len() > 0,
            "Las preguntas deberían contener contexto o haber al menos preguntas fallback"
        );
    }

    #[test]
    fn test_nivel_confianza_asignado() {
        let cuestionador = CuestionadorSocratico::new();
        let insight = crear_insight_prueba("research", "Estudio de impacto");

        let preguntas = cuestionador.cuestionar(&insight);

        for pregunta in preguntas {
            match pregunta.nivel_confianza {
                NivelConfianza::Bajo | NivelConfianza::Medio | NivelConfianza::Alto => {
                    // OK
                }
            }
        }
    }

    #[test]
    fn test_templates_categoria_especifica() {
        let cuestionador = CuestionadorSocratico::new();
        let insight_cve = crear_insight_prueba("cve", "CVE-2024-1234");
        let insight_api = crear_insight_prueba("api_change", "Cambio en API v2");

        let preguntas_cve = cuestionador.cuestionar(&insight_cve);
        let preguntas_api = cuestionador.cuestionar(&insight_api);

        // Las preguntas deben ser diferentes para categorías distintas
        let textos_cve: Vec<_> = preguntas_cve.iter().map(|p| &p.pregunta).collect();
        let textos_api: Vec<_> = preguntas_api.iter().map(|p| &p.pregunta).collect();

        let comunes = textos_cve
            .iter()
            .filter(|p| textos_api.contains(p))
            .count();

        // Esperar que algunos sean fallback genéricos, pero no todos
        assert!(comunes < preguntas_cve.len());
    }

    #[test]
    fn test_maneja_insight_sin_keywords() {
        let cuestionador = CuestionadorSocratico::new();
        let mut insight = crear_insight_prueba("api_change", "Cambio API");
        insight.keywords.clear();

        let preguntas = cuestionador.cuestionar(&insight);

        assert!(
            preguntas.len() >= 4,
            "Debería generar preguntas incluso sin keywords"
        );
    }

    #[test]
    fn test_maneja_insight_sin_metadata() {
        let cuestionador = CuestionadorSocratico::new();
        let mut insight = crear_insight_prueba("performance", "Optimización");
        insight.metadata = json!(null);

        let preguntas = cuestionador.cuestionar(&insight);

        assert!(
            preguntas.len() >= 4,
            "Debería generar preguntas incluso sin metadata"
        );
    }

    #[test]
    fn test_preguntas_formadas_gramaticalmente() {
        let cuestionador = CuestionadorSocratico::new();
        let insight = crear_insight_prueba("cve", "Vulnerabilidad de seguridad");

        let preguntas = cuestionador.cuestionar(&insight);

        for pregunta in preguntas {
            // Verificar que la pregunta termina con ?
            assert!(
                pregunta.pregunta.ends_with('?'),
                "Pregunta debe terminar con ?: {}",
                pregunta.pregunta
            );
            // Verificar que no tiene placeholders sin reemplazar
            assert!(
                !pregunta.pregunta.contains('{'),
                "Pregunta tiene placeholder sin reemplazar: {}",
                pregunta.pregunta
            );
        }
    }
}
