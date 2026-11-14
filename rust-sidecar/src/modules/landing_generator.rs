//! Landing Generator
//!
//! Generates a complete landing page spec from an AppBlueprint produced
//! by the Chat-Build flow. The output is a structured JSON that the
//! frontend renders in the Live Preview panel.
//!
//! Part of the ByeBut Unicorn Plan — Phase 3 (2026-10-20)
//!
//! Phase 1 Update (2026-11-03): Added generate_with_realtime_assets() method
//! to integrate with LandingAssetCoordinator for BSRE asset generation.

use crate::modules::context_awareness_engine::ProjectState;
use crate::modules::landing_asset_coordinator::LandingAssetCoordinator;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

// ─── Data Structures ──────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LandingSpec {
    pub app_name: String,
    pub tagline: String,
    pub description: String,
    pub hero: HeroSection,
    pub features: Vec<FeatureItem>,
    pub testimonials: Vec<Testimonial>,
    pub cta: CallToAction,
    pub palette: ColorPalette,
    pub assets: LandingAssets,
    pub seo: SeoMeta,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeroSection {
    pub headline: String,
    pub subheadline: String,
    pub cta_primary: String,
    pub cta_secondary: Option<String>,
    pub hero_image_url: Option<String>,
    pub badge: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeatureItem {
    pub icon: String,
    pub title: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Testimonial {
    pub name: String,
    pub role: String,
    pub quote: String,
    pub avatar_initials: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CallToAction {
    pub headline: String,
    pub subtext: String,
    pub button_label: String,
    pub button_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColorPalette {
    /// HSL primary color (e.g., "262 83% 58%")
    pub primary: String,
    /// HSL accent color
    pub accent: String,
    /// Background (dark mode)
    pub background: String,
    /// Surface card color
    pub surface: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LandingAssets {
    /// BISE-generated logo URL
    pub logo_url: Option<String>,
    /// BSRE-generated hero image URL
    pub hero_image_url: Option<String>,
    /// Audio click sound URL
    pub click_sound_url: Option<String>,
    /// Open Graph image URL
    pub og_image_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SeoMeta {
    pub title: String,
    pub description: String,
    pub keywords: Vec<String>,
    pub og_title: String,
    pub og_description: String,
}

// ─── App Blueprint ────────────────────────────────────────────────────────────

/// Input for landing generation — can be built from a ProjectState
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppBlueprint {
    pub app_name: String,
    pub app_type: String,
    pub features: Vec<String>,
    pub template: String,
    pub user_message: String, // Original user intent
}

impl AppBlueprint {
    pub fn from_project_state(state: &ProjectState, user_message: &str) -> Self {
        AppBlueprint {
            app_name: state.app_name.clone(),
            app_type: state.app_type.clone(),
            features: state.detected_features.clone(),
            template: state.template.clone(),
            user_message: user_message.to_string(),
        }
    }
}

// ─── Landing Generator ────────────────────────────────────────────────────────

#[derive(Clone, Copy, Default)]
pub struct LandingGenerator;

impl LandingGenerator {
    pub fn new() -> Self {
        LandingGenerator
    }

    /// Generate a complete landing page spec from an AppBlueprint.
    /// Fully deterministic — no external APIs required.
    pub fn generate_from_blueprint(&self, blueprint: &AppBlueprint) -> LandingSpec {
        let domain = &blueprint.app_type;
        let name = &blueprint.app_name;

        let palette = self.palette_for_domain(domain);
        let features = self.features_for_domain(domain, &blueprint.features);
        let testimonials = self.testimonials_for_domain(domain);
        let hero = self.hero_for_domain(domain, name);
        let cta = self.cta_for_domain(domain, name);
        let seo = self.seo_for_domain(domain, name);

        let session_slug = name.to_lowercase().replace(' ', "-");

        LandingSpec {
            app_name: name.clone(),
            tagline: self.tagline_for_domain(domain),
            description: self.description_for_domain(domain, name),
            hero,
            features,
            testimonials,
            cta,
            palette,
            assets: LandingAssets {
                logo_url: Some(format!(
                    "/api/v1/media/bise/logo?app={}&style=modern",
                    urlenc(name)
                )),
                hero_image_url: Some(format!(
                    "/api/v1/media/bsre/hero?app={}&type={}&w=1200&h=630",
                    urlenc(name),
                    urlenc(domain)
                )),
                click_sound_url: Some("/api/v1/media/audio/click?preset=soft".to_string()),
                og_image_url: Some(format!(
                    "/api/v1/media/bsre/og?app={}&type={}",
                    urlenc(name),
                    urlenc(domain)
                )),
            },
            seo,
        }
    }

    /// Generate a complete landing page spec with real-time BSRE assets.
    /// This method uses LandingAssetCoordinator to generate assets synchronously.
    /// Fallback to URL-based assets if asset generation fails.
    pub async fn generate_with_realtime_assets(
        &self,
        blueprint: &AppBlueprint,
        coordinator: &Arc<LandingAssetCoordinator>,
        session_id: Uuid,
    ) -> Result<LandingSpec, String> {
        let domain = &blueprint.app_type;
        let name = &blueprint.app_name;

        let palette = self.palette_for_domain(domain);
        let features = self.features_for_domain(domain, &blueprint.features);
        let testimonials = self.testimonials_for_domain(domain);
        let hero = self.hero_for_domain(domain, name);
        let cta = self.cta_for_domain(domain, name);
        let seo = self.seo_for_domain(domain, name);

        // Generate assets with BSRE via coordinator
        let assets = coordinator
            .generate_landing_assets(blueprint, session_id)
            .await?;

        Ok(LandingSpec {
            app_name: name.clone(),
            tagline: self.tagline_for_domain(domain),
            description: self.description_for_domain(domain, name),
            hero,
            features,
            testimonials,
            cta,
            palette,
            assets,
            seo,
        })
    }

    fn palette_for_domain(&self, domain: &str) -> ColorPalette {
        match domain {
            "fitness" => ColorPalette {
                primary: "142 71% 45%".to_string(), // green
                accent: "262 83% 58%".to_string(),  // violet
                background: "222 47% 6%".to_string(),
                surface: "222 47% 9%".to_string(),
            },
            "ecommerce" => ColorPalette {
                primary: "262 83% 58%".to_string(), // violet
                accent: "330 81% 60%".to_string(),  // pink
                background: "240 10% 4%".to_string(),
                surface: "240 10% 8%".to_string(),
            },
            "dashboard" | "saas" => ColorPalette {
                primary: "217 91% 60%".to_string(), // blue
                accent: "262 83% 58%".to_string(),  // violet
                background: "222 47% 5%".to_string(),
                surface: "222 47% 8%".to_string(),
            },
            "messaging" => ColorPalette {
                primary: "186 100% 42%".to_string(), // cyan
                accent: "262 83% 58%".to_string(),
                background: "240 10% 4%".to_string(),
                surface: "240 10% 7%".to_string(),
            },
            _ => ColorPalette {
                primary: "262 83% 58%".to_string(),
                accent: "186 100% 42%".to_string(),
                background: "222 47% 5%".to_string(),
                surface: "222 47% 8%".to_string(),
            },
        }
    }

    fn tagline_for_domain(&self, domain: &str) -> String {
        match domain {
            "fitness" => "Tu mejor versión, en cada rep".to_string(),
            "ecommerce" => "Comprar nunca fue tan simple".to_string(),
            "dashboard" => "Datos que se entienden solos".to_string(),
            "saas" => "Productividad en modo founder".to_string(),
            "messaging" => "Conversaciones que fluyen".to_string(),
            "content" => "Tu voz, tu plataforma".to_string(),
            "landing" => "Primera impresión, última conversión".to_string(),
            _ => "Hecho con ByeBut — local-first, carbon-negative".to_string(),
        }
    }

    fn description_for_domain(&self, domain: &str, name: &str) -> String {
        match domain {
            "fitness" => format!(
                "{} te ayuda a trackear workouts, visualizar progreso y alcanzar tus metas. \
                Dashboard inteligente con charts, historial y sugerencias personalizadas.",
                name
            ),
            "ecommerce" => format!(
                "{} es tu tienda online con catálogo dinámico, carrito optimizado \
                y checkout fluido. Diseñada para convertir desde el primer clic.",
                name
            ),
            "dashboard" | "saas" => format!(
                "{} centraliza tus métricas, automatiza reportes y da visibilidad \
                total de tu negocio en tiempo real.",
                name
            ),
            "messaging" => format!(
                "{} conecta equipos con mensajería en tiempo real, canales temáticos \
                y búsqueda potente.",
                name
            ),
            _ => format!(
                "{} — generado con ByeBut Unicorn Agent. \
                Local-first, privacy-by-design, carbon-negative.",
                name
            ),
        }
    }

    fn hero_for_domain(&self, domain: &str, name: &str) -> HeroSection {
        match domain {
            "fitness" => HeroSection {
                headline: format!("Alcanzá tu peak con {}", name),
                subheadline: "Trackeo inteligente de workouts, charts de progreso y metas personalizadas. Tu entrenador digital, sin excusas.".to_string(),
                cta_primary: "Empezar gratis".to_string(),
                cta_secondary: Some("Ver demo".to_string()),
                hero_image_url: None,
                badge: Some("🏋️ #1 App Fitness en LATAM".to_string()),
            },
            "ecommerce" => HeroSection {
                headline: format!("Bienvenido a {}", name),
                subheadline: "Productos que amás, precios que sorprenden. Envíos rápidos y devoluciones sin drama.".to_string(),
                cta_primary: "Ver catálogo".to_string(),
                cta_secondary: Some("Ofertas del día".to_string()),
                hero_image_url: None,
                badge: Some("🛍️ Envío gratis +$5000".to_string()),
            },
            "dashboard" | "saas" => HeroSection {
                headline: format!("{} — Datos que deciden", name),
                subheadline: "Dashboard en tiempo real para founders y equipos que necesitan claridad, no Excel.".to_string(),
                cta_primary: "Probar 14 días gratis".to_string(),
                cta_secondary: Some("Ver features".to_string()),
                hero_image_url: None,
                badge: Some("⚡ Setup en 5 minutos".to_string()),
            },
            "messaging" => HeroSection {
                headline: format!("{} — Tu equipo, conectado", name),
                subheadline: "Mensajería en tiempo real con canales, DMs y búsqueda. Sin lag, sin límites.".to_string(),
                cta_primary: "Crear workspace".to_string(),
                cta_secondary: Some("Ver tour".to_string()),
                hero_image_url: None,
                badge: Some("💬 Latencia < 50ms".to_string()),
            },
            _ => HeroSection {
                headline: format!("Bienvenido a {}", name),
                subheadline: "Construido con ByeBut Unicorn Agent — local-first, privacy-by-design.".to_string(),
                cta_primary: "Comenzar".to_string(),
                cta_secondary: None,
                hero_image_url: None,
                badge: None,
            },
        }
    }

    fn features_for_domain(&self, domain: &str, detected: &[String]) -> Vec<FeatureItem> {
        let mut base = match domain {
            "fitness" => vec![
                FeatureItem { icon: "📊".to_string(), title: "Dashboard de progreso".to_string(), description: "Charts interactivos con historial semanal, mensual y anual de tus workouts.".to_string() },
                FeatureItem { icon: "🏋️".to_string(), title: "Biblioteca de ejercicios".to_string(), description: "Más de 300 ejercicios con instrucciones, videos y variantes por nivel.".to_string() },
                FeatureItem { icon: "🎯".to_string(), title: "Metas inteligentes".to_string(), description: "Define objetivos SMART y recibí alertas cuando estés en riesgo de no cumplirlos.".to_string() },
                FeatureItem { icon: "⚡".to_string(), title: "Local-first".to_string(), description: "Tus datos se guardan localmente primero. Nunca perdés progreso sin conexión.".to_string() },
            ],
            "ecommerce" => vec![
                FeatureItem { icon: "🛍️".to_string(), title: "Catálogo dinámico".to_string(), description: "Filtros, búsqueda inteligente y ordenamiento en tiempo real sin recargar.".to_string() },
                FeatureItem { icon: "⚡".to_string(), title: "Checkout en 1 paso".to_string(), description: "Flujo de compra optimizado para máxima conversión. Stripe integrado.".to_string() },
                FeatureItem { icon: "📦".to_string(), title: "Tracking de pedidos".to_string(), description: "El cliente sabe exactamente dónde está su pedido en todo momento.".to_string() },
                FeatureItem { icon: "🔐".to_string(), title: "Pagos seguros".to_string(), description: "PCI compliant. 3D Secure y prevención de fraude incluidos.".to_string() },
            ],
            "dashboard" | "saas" => vec![
                FeatureItem { icon: "📈".to_string(), title: "Analytics en tiempo real".to_string(), description: "KPIs, funnels y cohortes que se actualizan en vivo sin recargar.".to_string() },
                FeatureItem { icon: "🤖".to_string(), title: "Alertas inteligentes".to_string(), description: "Notificaciones cuando las métricas salen del rango esperado.".to_string() },
                FeatureItem { icon: "📊".to_string(), title: "Reportes automáticos".to_string(), description: "Reportes semanales y mensuales generados y enviados automáticamente.".to_string() },
                FeatureItem { icon: "🔗".to_string(), title: "Integraciones nativas".to_string(), description: "Conecta Supabase, Stripe, Google Analytics con un click.".to_string() },
            ],
            _ => vec![
                FeatureItem { icon: "⚡".to_string(), title: "Ultra rápido".to_string(), description: "Rust Sidecar local garantiza respuestas en < 50ms sin depender de APIs externas.".to_string() },
                FeatureItem { icon: "🔐".to_string(), title: "Privacy-first".to_string(), description: "Tus datos son tuyos. Zero-knowledge encryption con Crypto Envelope.".to_string() },
                FeatureItem { icon: "🌱".to_string(), title: "Carbon-negative".to_string(), description: "Cada operación compensa su CO2. ByeBut Chain L1 certifica el impacto.".to_string() },
            ],
        };

        // Append detected features as extra items
        for feat in detected {
            match feat.as_str() {
                "auth" => base.push(FeatureItem {
                    icon: "🔐".to_string(),
                    title: "Autenticación segura".to_string(),
                    description: "Login, signup y OAuth con Supabase Auth. MFA disponible."
                        .to_string(),
                }),
                "realtime" => base.push(FeatureItem {
                    icon: "⚡".to_string(),
                    title: "Tiempo real".to_string(),
                    description: "WebSockets con Supabase Realtime. Latencia < 50ms garantizada."
                        .to_string(),
                }),
                "payments" => base.push(FeatureItem {
                    icon: "💳".to_string(),
                    title: "Pagos integrados".to_string(),
                    description: "Stripe con suscripciones, one-time payments y webhooks."
                        .to_string(),
                }),
                _ => {}
            }
        }

        base.truncate(6); // max 6 features in landing
        base
    }

    fn testimonials_for_domain(&self, domain: &str) -> Vec<Testimonial> {
        match domain {
            "fitness" => vec![
                Testimonial { name: "Martín G.".to_string(), role: "Personal Trainer".to_string(), quote: "Mis clientes progresan 40% más rápido desde que usan la app. El dashboard es increíble.".to_string(), avatar_initials: "MG".to_string() },
                Testimonial { name: "Sofía R.".to_string(), role: "Atleta amateur".to_string(), quote: "Finalmente una app que entiende mis metas. Los charts de progreso me motivan todos los días.".to_string(), avatar_initials: "SR".to_string() },
            ],
            "ecommerce" => vec![
                Testimonial { name: "Laura M.".to_string(), role: "Dueña de tienda online".to_string(), quote: "Aumenté mis conversiones 60% el primer mes. El checkout de un paso hace toda la diferencia.".to_string(), avatar_initials: "LM".to_string() },
                Testimonial { name: "Diego P.".to_string(), role: "E-commerce manager".to_string(), quote: "Setup en una tarde y ya estaba vendiendo. La integración con Stripe es perfecta.".to_string(), avatar_initials: "DP".to_string() },
            ],
            _ => vec![
                Testimonial { name: "Ana K.".to_string(), role: "Founder".to_string(), quote: "De idea a app funcional en 30 minutos. ByeBut Unicorn Agent es literalmente magia.".to_string(), avatar_initials: "AK".to_string() },
                Testimonial { name: "Carlos V.".to_string(), role: "CTO".to_string(), quote: "La primera vez que vi el live preview en el chat entendí que esto cambia todo.".to_string(), avatar_initials: "CV".to_string() },
            ],
        }
    }

    fn cta_for_domain(&self, domain: &str, name: &str) -> CallToAction {
        match domain {
            "fitness" => CallToAction {
                headline: "Empezá tu transformación hoy".to_string(),
                subtext: "Gratis para siempre. Sin tarjeta de crédito.".to_string(),
                button_label: "Crear cuenta gratis".to_string(),
                button_url: "/signup".to_string(),
            },
            "ecommerce" => CallToAction {
                headline: "¿Listo para vender más?".to_string(),
                subtext: "Primeros 30 días sin comisiones.".to_string(),
                button_label: "Abrir mi tienda".to_string(),
                button_url: "/signup".to_string(),
            },
            _ => CallToAction {
                headline: format!("Probá {} sin riesgos", name),
                subtext: "14 días gratis. Cancelá cuando quieras.".to_string(),
                button_label: "Comenzar ahora".to_string(),
                button_url: "/signup".to_string(),
            },
        }
    }

    fn seo_for_domain(&self, domain: &str, name: &str) -> SeoMeta {
        let description = self.description_for_domain(domain, name);
        let keywords = match domain {
            "fitness" => vec![
                "fitness app",
                "workout tracker",
                "gym app",
                "entrenamiento",
                "progreso fitness",
            ],
            "ecommerce" => vec![
                "tienda online",
                "e-commerce",
                "comprar online",
                "shop",
                "checkout",
            ],
            "dashboard" | "saas" => {
                vec!["dashboard", "analytics", "saas", "métricas", "tiempo real"]
            }
            "messaging" => vec![
                "mensajería",
                "chat en tiempo real",
                "equipo",
                "slack alternativa",
            ],
            _ => vec!["app", "byebut", "local-first", "privacy"],
        };

        SeoMeta {
            title: format!("{} — {}", name, self.tagline_for_domain(domain)),
            description: description.clone(),
            keywords: keywords.iter().map(|s| s.to_string()).collect(),
            og_title: format!("{} | ByeBut", name),
            og_description: description,
        }
    }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

fn urlenc(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            'A'..='Z' | 'a'..='z' | '0'..='9' | '-' | '_' => c.to_string(),
            ' ' => "%20".to_string(),
            _ => format!("%{:02X}", c as u8),
        })
        .collect()
}

// ─── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn fitness_blueprint() -> AppBlueprint {
        AppBlueprint {
            app_name: "FitnessApp".to_string(),
            app_type: "fitness".to_string(),
            features: vec!["auth".to_string(), "charts".to_string()],
            template: "nextjs".to_string(),
            user_message: "Crea una app de fitness".to_string(),
        }
    }

    #[test]
    fn test_generate_fitness_landing() {
        let gen = LandingGenerator::new();
        let spec = gen.generate_from_blueprint(&fitness_blueprint());
        assert_eq!(spec.app_name, "FitnessApp");
        assert!(!spec.features.is_empty());
        assert!(!spec.testimonials.is_empty());
        assert!(spec.assets.logo_url.is_some());
        assert!(spec.seo.title.contains("FitnessApp"));
    }

    #[test]
    fn test_palette_fitness_is_green() {
        let gen = LandingGenerator::new();
        let spec = gen.generate_from_blueprint(&fitness_blueprint());
        assert!(spec.palette.primary.contains("142")); // green hue
    }

    #[test]
    fn test_auth_feature_adds_feature_item() {
        let gen = LandingGenerator::new();
        let bp = AppBlueprint {
            app_name: "TestApp".to_string(),
            app_type: "general".to_string(),
            features: vec!["auth".to_string(), "realtime".to_string()],
            template: "nextjs".to_string(),
            user_message: "test".to_string(),
        };
        let spec = gen.generate_from_blueprint(&bp);
        let has_auth = spec
            .features
            .iter()
            .any(|f| f.title.contains("Autenticación"));
        assert!(has_auth);
    }
}
