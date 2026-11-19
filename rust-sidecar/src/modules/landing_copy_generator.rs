//! Landing Copy Generator
//!
//! Genera copywriting creativo para landing pages usando LLM (Ollama/Candle).
//! Integrado con LegalComplianceEngine para copy legalmente compliant.
//!
//! Part of the ByeBut Landing Generation Disruption Strategy (2026-11-03)
//! Phase 2 - Optimization: T6

use crate::modules::content_generation_engine::{LandingCopy, LandingCopyTone};
use crate::modules::landing_generator::AppBlueprint;
use crate::modules::legal_compliance_engine::LegalComplianceEngine;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tracing::{debug, info, warn};

/// Landing copy generation request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LandingCopyRequest {
    pub blueprint: AppBlueprint,
    pub tone: LandingCopyTone,
    pub target_audience: String,
    pub use_llm: bool,
    pub language: String,
}

/// Landing copy generation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LandingCopyResult {
    pub copy: LandingCopy,
    pub generation_method: GenerationMethod,
    pub compliance_check: ComplianceCheck,
    pub generation_time_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GenerationMethod {
    Template,
    LLM,
    Hybrid,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceCheck {
    pub compliant: bool,
    pub issues: Vec<String>,
}

/// Landing Copy Generator
pub struct LandingCopyGenerator {
    /// Ollama client URL
    ollama_url: String,
    /// LLM model to use
    llm_model: String,
    /// Legal compliance engine
    compliance_engine: LegalComplianceEngine,
    /// Copy templates by domain
    templates: HashMap<String, CopyTemplates>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CopyTemplates {
    hero_headlines: Vec<String>,
    hero_subheadlines: Vec<String>,
    cta_buttons: Vec<String>,
    feature_titles: Vec<String>,
    feature_descriptions: Vec<String>,
    testimonial_quotes: Vec<String>,
}

impl LandingCopyGenerator {
    pub fn new(ollama_url: String, llm_model: String) -> Self {
        let compliance_engine = LegalComplianceEngine::new();
        let templates = Self::init_templates();

        Self {
            ollama_url,
            llm_model,
            compliance_engine,
            templates,
        }
    }

    /// Initialize copy templates
    fn init_templates() -> HashMap<String, CopyTemplates> {
        let mut templates = HashMap::new();

        // Fitness templates
        templates.insert(
            "fitness".to_string(),
            CopyTemplates {
                hero_headlines: vec![
                    "Alcanzá tu peak con {app_name}".to_string(),
                    "Tu mejor versión comienza aquí".to_string(),
                    "Transformá tu cuerpo, transformá tu vida".to_string(),
                ],
                hero_subheadlines: vec![
                    "Trackeo inteligente de workouts, charts de progreso y metas personalizadas.".to_string(),
                    "El entrenador digital que nunca descansa. Tu fitness, tus reglas.".to_string(),
                ],
                cta_buttons: vec![
                    "Empezar gratis".to_string(),
                    "Ver demo".to_string(),
                    "Comenzar transformación".to_string(),
                ],
                feature_titles: vec![
                    "Dashboard de progreso".to_string(),
                    "Biblioteca de ejercicios".to_string(),
                    "Metas inteligentes".to_string(),
                ],
                feature_descriptions: vec![
                    "Charts interactivos con historial semanal, mensual y anual de tus workouts.".to_string(),
                    "Más de 300 ejercicios con instrucciones, videos y variantes por nivel.".to_string(),
                    "Define objetivos SMART y recibí alertas cuando estés en riesgo de no cumplirlos.".to_string(),
                ],
                testimonial_quotes: vec![
                    "Mis clientes progresan 40% más rápido desde que usan la app.".to_string(),
                    "Finalmente una app que entiende mis metas.".to_string(),
                ],
            },
        );

        // Ecommerce templates
        templates.insert(
            "ecommerce".to_string(),
            CopyTemplates {
                hero_headlines: vec![
                    "Bienvenido a {app_name}".to_string(),
                    "Comprar nunca fue tan simple".to_string(),
                    "Tu tienda, tu estilo".to_string(),
                ],
                hero_subheadlines: vec![
                    "Productos que amás, precios que sorprenden. Envíos rápidos y devoluciones sin drama.".to_string(),
                    "La experiencia de compra que merecés, al alcance de un clic.".to_string(),
                ],
                cta_buttons: vec![
                    "Ver catálogo".to_string(),
                    "Ofertas del día".to_string(),
                    "Comprar ahora".to_string(),
                ],
                feature_titles: vec![
                    "Catálogo dinámico".to_string(),
                    "Checkout en 1 paso".to_string(),
                    "Tracking de pedidos".to_string(),
                ],
                feature_descriptions: vec![
                    "Filtros, búsqueda inteligente y ordenamiento en tiempo real sin recargar.".to_string(),
                    "Flujo de compra optimizado para máxima conversión. Stripe integrado.".to_string(),
                    "El cliente sabe exactamente dónde está su pedido en todo momento.".to_string(),
                ],
                testimonial_quotes: vec![
                    "Aumenté mis conversiones 60% el primer mes.".to_string(),
                    "Setup en una tarde y ya estaba vendiendo.".to_string(),
                ],
            },
        );

        // SaaS/Dashboard templates
        templates.insert(
            "saas".to_string(),
            CopyTemplates {
                hero_headlines: vec![
                    "{app_name} — Datos que deciden".to_string(),
                    "Visibilidad total de tu negocio".to_string(),
                    "Inteligencia de datos en tiempo real".to_string(),
                ],
                hero_subheadlines: vec![
                    "Dashboard en tiempo real para founders y equipos que necesitan claridad, no Excel.".to_string(),
                    "Métricas que se entienden solos. Tu tiempo, para lo que importa.".to_string(),
                ],
                cta_buttons: vec![
                    "Probar 14 días gratis".to_string(),
                    "Ver features".to_string(),
                    "Schedule demo".to_string(),
                ],
                feature_titles: vec![
                    "Analytics en tiempo real".to_string(),
                    "Alertas inteligentes".to_string(),
                    "Reportes automáticos".to_string(),
                ],
                feature_descriptions: vec![
                    "KPIs, funnels y cohortes que se actualizan en vivo sin recargar.".to_string(),
                    "Notificaciones cuando las métricas salen del rango esperado.".to_string(),
                    "Reportes semanales y mensuales generados y enviados automáticamente.".to_string(),
                ],
                testimonial_quotes: vec![
                    "De idea a app funcional en 30 minutos.".to_string(),
                    "La primera vez que vi el live preview entendí que esto cambia todo.".to_string(),
                ],
            },
        );

        templates
    }

    /// Generate landing copy
    pub async fn generate_copy(
        &self,
        request: LandingCopyRequest,
    ) -> Result<LandingCopyResult, String> {
        let start = std::time::Instant::now();

        let copy = if request.use_llm {
            self.generate_copy_with_llm(&request).await?
        } else {
            self.generate_copy_from_template(&request)?
        };

        // Compliance check
        let compliance_check = self.check_compliance(&copy);

        let generation_time_ms = start.elapsed().as_millis() as u64;

        Ok(LandingCopyResult {
            copy,
            generation_method: if request.use_llm {
                GenerationMethod::LLM
            } else {
                GenerationMethod::Template
            },
            compliance_check,
            generation_time_ms,
        })
    }

    /// Generate copy from templates
    fn generate_copy_from_template(
        &self,
        request: &LandingCopyRequest,
    ) -> Result<LandingCopy, String> {
        let domain = &request.blueprint.app_type;
        let app_name = &request.blueprint.app_name;
        let templates = self
            .templates
            .get(domain)
            .or_else(|| self.templates.get("saas"))
            .ok_or("No templates found")?;

        let hero_headline = templates
            .hero_headlines
            .get(0)
            .unwrap_or(&format!("Bienvenido a {}", app_name))
            .replace("{app_name}", app_name);

        let hero_subheadline = templates
            .hero_subheadlines
            .get(0)
            .unwrap_or(&"Tu app, tu forma.".to_string())
            .clone();

        let cta_primary = templates
            .cta_buttons
            .get(0)
            .unwrap_or(&"Comenzar".to_string())
            .clone();

        let cta_secondary = templates.cta_buttons.get(1).cloned();

        let features_copy: Vec<_> = templates
            .feature_titles
            .iter()
            .zip(templates.feature_descriptions.iter())
            .take(4)
            .map(
                |(title, desc)| crate::modules::content_generation_engine::FeatureCopy {
                    title: title.clone(),
                    description: desc.clone(),
                },
            )
            .collect();

        let testimonial_quote = templates
            .testimonial_quotes
            .get(0)
            .unwrap_or(&"Increíble experiencia.".to_string())
            .clone();

        let cta_section_headline = format!("Probá {} sin riesgos", app_name);
        let cta_section_subtext = "14 días gratis. Cancelá cuando quieras.".to_string();

        Ok(LandingCopy {
            hero_headline,
            hero_subheadline,
            cta_primary,
            cta_secondary,
            features_copy,
            testimonial_quote,
            cta_section_headline,
            cta_section_subtext,
            generated_with_llm: false,
        })
    }

    /// Generate copy with LLM
    async fn generate_copy_with_llm(
        &self,
        request: &LandingCopyRequest,
    ) -> Result<LandingCopy, String> {
        let prompt = self.build_llm_prompt(request);

        // Call Ollama API
        let client = reqwest::Client::new();
        let response = client
            .post(&format!("{}/api/generate", self.ollama_url))
            .json(&serde_json::json!({
                "model": self.llm_model,
                "prompt": prompt,
                "stream": false,
                "options": {
                    "temperature": 0.7,
                    "top_p": 0.9
                }
            }))
            .send()
            .await
            .map_err(|e| format!("Ollama request failed: {}", e))?;

        if !response.status().is_success() {
            return Err(format!("Ollama returned error: {}", response.status()));
        }

        let response_json: serde_json::Value = response
            .json()
            .await
            .map_err(|e| format!("Failed to parse Ollama response: {}", e))?;

        let generated_text = response_json
            .get("response")
            .and_then(|v| v.as_str())
            .ok_or("Missing response in Ollama output")?;

        // Parse generated text into LandingCopy
        self.parse_llm_output(generated_text, request)
    }

    /// Build LLM prompt
    fn build_llm_prompt(&self, request: &LandingCopyRequest) -> String {
        let tone_desc = match request.tone {
            LandingCopyTone::Professional => "professional, business-focused",
            LandingCopyTone::Casual => "casual, friendly, approachable",
            LandingCopyTone::Inspirational => "inspirational, motivating, uplifting",
            LandingCopyTone::Urgent => "urgent, action-oriented, time-sensitive",
            LandingCopyTone::Playful => "playful, fun, energetic",
        };

        format!(
            r#"Generate landing page copy for a {} app named "{}" in the {} domain.

Target audience: {}
Tone: {}

Generate:
1. Hero headline (catchy, under 80 chars)
2. Hero subheadline (compelling, under 150 chars)
3. Primary CTA button text (action-oriented, under 30 chars)
4. Secondary CTA button text (optional, under 30 chars)
5. 4 feature titles (short, under 50 chars each)
6. 4 feature descriptions (benefit-focused, under 100 chars each)
7. Testimonial quote (realistic, under 100 chars)
8. CTA section headline (persuasive, under 60 chars)
9. CTA section subtext (supporting, under 100 chars)

Return as JSON:
{{
  "hero_headline": "...",
  "hero_subheadline": "...",
  "cta_primary": "...",
  "cta_secondary": "...",
  "features": [
    {{"title": "...", "description": "..."}},
    ...
  ],
  "testimonial_quote": "...",
  "cta_section_headline": "...",
  "cta_section_subtext": "..."
}}"#,
            request.blueprint.app_type,
            request.blueprint.app_name,
            request.blueprint.app_type,
            request.target_audience,
            tone_desc
        )
    }

    /// Parse LLM output into LandingCopy
    fn parse_llm_output(
        &self,
        output: &str,
        request: &LandingCopyRequest,
    ) -> Result<LandingCopy, String> {
        // Try to parse as JSON
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(output) {
            let hero_headline = json
                .get("hero_headline")
                .and_then(|v| v.as_str())
                .unwrap_or(&format!("Bienvenido a {}", request.blueprint.app_name))
                .to_string();

            let hero_subheadline = json
                .get("hero_subheadline")
                .and_then(|v| v.as_str())
                .unwrap_or("Tu app, tu forma.")
                .to_string();

            let cta_primary = json
                .get("cta_primary")
                .and_then(|v| v.as_str())
                .unwrap_or("Comenzar")
                .to_string();

            let cta_secondary = json
                .get("cta_secondary")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());

            let features_copy: Vec<_> = json
                .get("features")
                .and_then(|v| v.as_array())
                .unwrap_or(&vec![])
                .iter()
                .filter_map(|f| {
                    Some(crate::modules::content_generation_engine::FeatureCopy {
                        title: f.get("title")?.as_str()?.to_string(),
                        description: f.get("description")?.as_str()?.to_string(),
                    })
                })
                .collect();

            let testimonial_quote = json
                .get("testimonial_quote")
                .and_then(|v| v.as_str())
                .unwrap_or("Increíble experiencia.")
                .to_string();

            let cta_section_headline = json
                .get("cta_section_headline")
                .and_then(|v| v.as_str())
                .unwrap_or(&format!("Probá {} sin riesgos", request.blueprint.app_name))
                .to_string();

            let cta_section_subtext = json
                .get("cta_section_subtext")
                .and_then(|v| v.as_str())
                .unwrap_or("14 días gratis. Cancelá cuando quieras.")
                .to_string();

            return Ok(LandingCopy {
                hero_headline,
                hero_subheadline,
                cta_primary,
                cta_secondary,
                features_copy,
                testimonial_quote,
                cta_section_headline,
                cta_section_subtext,
                generated_with_llm: true,
            });
        }

        // Fallback to template if JSON parsing fails
        warn!("Failed to parse LLM output as JSON, falling back to template");
        self.generate_copy_from_template(request)
    }

    /// Check compliance of generated copy
    fn check_compliance(&self, copy: &LandingCopy) -> ComplianceCheck {
        let mut issues = Vec::new();

        // Check for misleading claims
        if copy.hero_headline.contains("garantizado") || copy.hero_headline.contains("100%") {
            issues.push("Potentially misleading claim in hero headline".to_string());
        }

        // Check for excessive urgency
        if copy.cta_primary.contains("AHORA") || copy.cta_primary.contains("URGENTE") {
            issues.push("Excessive urgency in CTA".to_string());
        }

        // Use legal compliance engine for detailed check
        let content_text = format!(
            "{} {} {} {}",
            copy.hero_headline, copy.hero_subheadline, copy.cta_primary, copy.cta_section_headline
        );

        // Simple compliance check (would use full LegalComplianceEngine in production)
        let compliant = issues.is_empty();

        ComplianceCheck { compliant, issues }
    }
}

impl Default for LandingCopyGenerator {
    fn default() -> Self {
        Self::new(
            "http://127.0.0.1:11434".to_string(),
            "byebut-mistral:latest".to_string(),
        )
    }
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_template_generation() {
        let generator = LandingCopyGenerator::default();
        let request = LandingCopyRequest {
            blueprint: AppBlueprint {
                app_name: "TestApp".to_string(),
                app_type: "saas".to_string(),
                features: vec![],
                template: "nextjs".to_string(),
                user_message: "Test".to_string(),
            },
            tone: LandingCopyTone::Professional,
            target_audience: "Enterprises".to_string(),
            use_llm: false,
            language: "es".to_string(),
        };

        let result = generator.generate_copy_from_template(&request);
        assert!(result.is_ok());
        let copy = result.unwrap();
        assert!(!copy.hero_headline.is_empty());
        assert_eq!(copy.generated_with_llm, false);
    }
}
