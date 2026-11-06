//! Landing Generator Backend - Rust Server
//!
//! Expone el módulo landing_generator como API REST
//! Integración con Mercado Pago para pagos SaaS

use axum::{
    extract::{Json, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Router,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tokio::net::TcpListener;
use tower_http::cors::{Any, CorsLayer};
use tracing::info;
use tracing_subscriber;

// ============================================================================
// LANDING GENERATOR MODULE (Simplified from ByeBut)
// ============================================================================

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
    pub seo: SeoMeta,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeroSection {
    pub headline: String,
    pub subheadline: String,
    pub cta_primary: String,
    pub cta_secondary: Option<String>,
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
    pub primary: String,
    pub accent: String,
    pub background: String,
    pub surface: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SeoMeta {
    pub title: String,
    pub description: String,
    pub keywords: Vec<String>,
    pub og_title: String,
    pub og_description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppBlueprint {
    pub app_name: String,
    pub app_type: String,
    pub features: Vec<String>,
    pub template: String,
    pub user_message: String,
}

#[derive(Clone)]
pub struct LandingGenerator;

impl LandingGenerator {
    pub fn new() -> Self {
        LandingGenerator
    }

    pub fn generate_from_blueprint(&self, blueprint: &AppBlueprint) -> LandingSpec {
        let domain = &blueprint.app_type;
        let name = &blueprint.app_name;

        let palette = self.palette_for_domain(domain);
        let features = self.features_for_domain(domain, &blueprint.features);
        let testimonials = self.testimonials_for_domain(domain);
        let hero = self.hero_for_domain(domain, name);
        let cta = self.cta_for_domain(domain, name);
        let seo = self.seo_for_domain(domain, name);

        LandingSpec {
            app_name: name.clone(),
            tagline: self.tagline_for_domain(domain),
            description: self.description_for_domain(domain, name),
            hero,
            features,
            testimonials,
            cta,
            palette,
            seo,
        }
    }

    pub fn export_html(&self, spec: &LandingSpec) -> String {
        let features_html = spec.features.iter().map(|f| {
            format!(
                r#"<div class="feature">
                    <h3>{} {}</h3>
                    <p>{}</p>
                </div>"#,
                f.icon, f.title, f.description
            )
        }).collect::<Vec<_>>().join("\n");

        let testimonials_html = spec.testimonials.iter().map(|t| {
            format!(
                r#"<div class="testimonial">
                    <p>"{}"</p>
                    <p><strong>{} — {}</strong></p>
                </div>"#,
                t.quote, t.name, t.role
            )
        }).collect::<Vec<_>>().join("\n");

        format!(
            r#"<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{}</title>
    <meta name="description" content="{}">
    <style>
        body {{
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            margin: 0;
            padding: 0;
            background: #1a1a2e;
            color: #fff;
        }}
        .container {{
            max-width: 1200px;
            margin: 0 auto;
            padding: 2rem;
        }}
        .hero {{
            text-align: center;
            padding: 4rem 2rem;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-radius: 1rem;
            margin-bottom: 2rem;
        }}
        .hero h1 {{
            font-size: 3rem;
            margin-bottom: 1rem;
        }}
        .hero p {{
            font-size: 1.25rem;
            margin-bottom: 2rem;
        }}
        .cta {{
            display: inline-block;
            padding: 1rem 2rem;
            background: #fff;
            color: #667eea;
            text-decoration: none;
            border-radius: 0.5rem;
            font-weight: bold;
        }}
        .features {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 2rem;
            margin: 2rem 0;
        }}
        .feature {{
            background: #16213e;
            padding: 2rem;
            border-radius: 0.5rem;
        }}
        .feature h3 {{
            margin-top: 0;
        }}
        .testimonials {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 2rem;
            margin: 2rem 0;
        }}
        .testimonial {{
            background: #16213e;
            padding: 2rem;
            border-radius: 0.5rem;
        }}
    </style>
</head>
<body>
    <div class="container">
        <div class="hero">
            <h1>{}</h1>
            <p>{}</p>
            <a href="{}" class="cta">{}</a>
        </div>
        <div class="features">
            {}
        </div>
        <div class="testimonials">
            {}
        </div>
    </div>
</body>
</html>"#,
            spec.seo.title,
            spec.seo.description,
            spec.hero.headline,
            spec.hero.subheadline,
            spec.cta.button_url,
            spec.cta.button_label,
            features_html,
            testimonials_html
        )
    }

    fn palette_for_domain(&self, domain: &str) -> ColorPalette {
        match domain {
            "fitness" => ColorPalette {
                primary: "142 71% 45%".to_string(),
                accent: "262 83% 58%".to_string(),
                background: "222 47% 6%".to_string(),
                surface: "222 47% 9%".to_string(),
            },
            "ecommerce" => ColorPalette {
                primary: "262 83% 58%".to_string(),
                accent: "330 81% 60%".to_string(),
                background: "240 10% 4%".to_string(),
                surface: "240 10% 8%".to_string(),
            },
            "dashboard" | "saas" => ColorPalette {
                primary: "217 91% 60%".to_string(),
                accent: "262 83% 58%".to_string(),
                background: "222 47% 5%".to_string(),
                surface: "222 47% 8%".to_string(),
            },
            "messaging" => ColorPalette {
                primary: "186 100% 42%".to_string(),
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
            _ => "Hecho con Landing Generator".to_string(),
        }
    }

    fn description_for_domain(&self, domain: &str, name: &str) -> String {
        match domain {
            "fitness" => format!(
                "{} te ayuda a trackear workouts, visualizar progreso y alcanzar tus metas.",
                name
            ),
            "ecommerce" => format!(
                "{} es tu tienda online con catálogo dinámico y checkout fluido.",
                name
            ),
            "dashboard" | "saas" => format!(
                "{} centraliza tus métricas y da visibilidad total de tu negocio en tiempo real.",
                name
            ),
            "messaging" => format!(
                "{} conecta equipos con mensajería en tiempo real y canales temáticos.",
                name
            ),
            _ => format!(
                "{} — generado con Landing Generator SaaS.",
                name
            ),
        }
    }

    fn hero_for_domain(&self, domain: &str, name: &str) -> HeroSection {
        match domain {
            "fitness" => HeroSection {
                headline: format!("Alcanzá tu peak con {}", name),
                subheadline: "Trackeo inteligente de workouts, charts de progreso y metas personalizadas.".to_string(),
                cta_primary: "Empezar gratis".to_string(),
                cta_secondary: Some("Ver demo".to_string()),
                badge: Some("🏋️ #1 App Fitness en LATAM".to_string()),
            },
            "ecommerce" => HeroSection {
                headline: format!("Bienvenido a {}", name),
                subheadline: "Productos que amás, precios que sorprenden. Envíos rápidos y devoluciones sin drama.".to_string(),
                cta_primary: "Ver catálogo".to_string(),
                cta_secondary: Some("Ofertas del día".to_string()),
                badge: Some("🛍️ Envío gratis +$5000".to_string()),
            },
            "dashboard" | "saas" => HeroSection {
                headline: format!("{} — Datos que deciden", name),
                subheadline: "Dashboard en tiempo real para founders y equipos que necesitan claridad.".to_string(),
                cta_primary: "Probar 14 días gratis".to_string(),
                cta_secondary: Some("Ver features".to_string()),
                badge: Some("⚡ Setup en 5 minutos".to_string()),
            },
            "messaging" => HeroSection {
                headline: format!("{} — Tu equipo, conectado", name),
                subheadline: "Mensajería en tiempo real con canales, DMs y búsqueda. Sin lag, sin límites.".to_string(),
                cta_primary: "Crear workspace".to_string(),
                cta_secondary: Some("Ver tour".to_string()),
                badge: Some("💬 Latencia < 50ms".to_string()),
            },
            _ => HeroSection {
                headline: format!("Bienvenido a {}", name),
                subheadline: "Construido con Landing Generator SaaS.".to_string(),
                cta_primary: "Comenzar".to_string(),
                cta_secondary: None,
                badge: None,
            },
        }
    }

    fn features_for_domain(&self, domain: &str, detected: &[String]) -> Vec<FeatureItem> {
        let mut base = match domain {
            "fitness" => vec![
                FeatureItem { icon: "📊".to_string(), title: "Dashboard de progreso".to_string(), description: "Charts interactivos con historial de tus workouts.".to_string() },
                FeatureItem { icon: "🏋️".to_string(), title: "Biblioteca de ejercicios".to_string(), description: "Más de 300 ejercicios con instrucciones y videos.".to_string() },
                FeatureItem { icon: "🎯".to_string(), title: "Metas inteligentes".to_string(), description: "Define objetivos SMART y recibí alertas personalizadas.".to_string() },
                FeatureItem { icon: "⚡".to_string(), title: "Local-first".to_string(), description: "Tus datos se guardan localmente primero.".to_string() },
            ],
            "ecommerce" => vec![
                FeatureItem { icon: "🛍️".to_string(), title: "Catálogo dinámico".to_string(), description: "Filtros y búsqueda inteligente en tiempo real.".to_string() },
                FeatureItem { icon: "💳".to_string(), title: "Checkout fluido".to_string(), description: "Pagos integrados con Mercado Pago.".to_string() },
                FeatureItem { icon: "📦".to_string(), title: "Gestión de inventario".to_string(), description: "Stock en tiempo real con alertas automáticas.".to_string() },
                FeatureItem { icon: "📊".to_string(), title: "Analytics".to_string(), description: "Métricas de ventas y comportamiento de usuarios.".to_string() },
            ],
            "dashboard" | "saas" => vec![
                FeatureItem { icon: "📊".to_string(), title: "Real-time dashboard".to_string(), description: "Métricas actualizadas al segundo con WebSockets.".to_string() },
                FeatureItem { icon: "🔔".to_string(), title: "Alertas inteligentes".to_string(), description: "Notificaciones proactivas de anomalías y oportunidades.".to_string() },
                FeatureItem { icon: "📈".to_string(), title: "Export data".to_string(), description: "Exporta en CSV, JSON o PDF con un click.".to_string() },
                FeatureItem { icon: "🔒".to_string(), title: "RBAC".to_string(), description: "Control de acceso granular por rol y permiso.".to_string() },
            ],
            "messaging" => vec![
                FeatureItem { icon: "💬".to_string(), title: "Mensajería en tiempo real".to_string(), description: "Latencia < 50ms con WebSockets.".to_string() },
                FeatureItem { icon: "📁".to_string(), title: "Canales temáticos".to_string(), description: "Organiza conversaciones por proyecto o equipo.".to_string() },
                FeatureItem { icon: "🔍".to_string(), title: "Búsqueda potente".to_string(), description: "Encuentra cualquier mensaje en segundos.".to_string() },
                FeatureItem { icon: "🔐".to_string(), title: "E2E encryption".to_string(), description: "Mensajes cifrados de extremo a extremo.".to_string() },
            ],
            _ => vec![
                FeatureItem { icon: "⚡".to_string(), title: "Fast".to_string(), description: "Optimizado para velocidad.".to_string() },
                FeatureItem { icon: "🎨".to_string(), title: "Beautiful".to_string(), description: "Diseño moderno y responsive.".to_string() },
                FeatureItem { icon: "🔒".to_string(), title: "Secure".to_string(), description: "Seguridad built-in.".to_string() },
            ],
        };

        // Add detected features if they're not duplicates
        for detected_feature in detected {
            if !base.iter().any(|f| f.title.contains(detected_feature)) {
                base.push(FeatureItem {
                    icon: "✨".to_string(),
                    title: detected_feature.clone(),
                    description: format!("Feature personalizado: {}", detected_feature),
                });
            }
        }

        base
    }

    fn testimonials_for_domain(&self, domain: &str) -> Vec<Testimonial> {
        match domain {
            "fitness" => vec![
                Testimonial {
                    name: "María González".to_string(),
                    role: "Coach".to_string(),
                    quote: "Me ayudó a entrenar a 500 alumnos con tracking personalizado.".to_string(),
                    avatar_initials: "MG".to_string(),
                },
                Testimonial {
                    name: "Juan Pérez".to_string(),
                    role: "Atleta".to_string(),
                    quote: "Mis tiempos mejoraron un 20% en 3 meses.".to_string(),
                    avatar_initials: "JP".to_string(),
                },
            ],
            "ecommerce" => vec![
                Testimonial {
                    name: "Ana López".to_string(),
                    role: "Fundadora".to_string(),
                    quote: "Ventas x3 en 6 meses con catálogo dinámico.".to_string(),
                    avatar_initials: "AL".to_string(),
                },
                Testimonial {
                    name: "Carlos Ruiz".to_string(),
                    role: "E-commerce Manager".to_string(),
                    quote: "Checkout más fluido = más conversiones.".to_string(),
                    avatar_initials: "CR".to_string(),
                },
            ],
            "dashboard" | "saas" => vec![
                Testimonial {
                    name: "Diego Fernández".to_string(),
                    role: "CTO".to_string(),
                    quote: "Visibilidad total de KPIs en tiempo real.".to_string(),
                    avatar_initials: "DF".to_string(),
                },
                Testimonial {
                    name: "Laura Martínez".to_string(),
                    role: "Product Manager".to_string(),
                    quote: "Tomas de decisiones basadas en datos, no en intuición.".to_string(),
                    avatar_initials: "LM".to_string(),
                },
            ],
            "messaging" => vec![
                Testimonial {
                    name: "Roberto Silva".to_string(),
                    role: "Lead Dev".to_string(),
                    quote: "Colaboración remota sin fricción.".to_string(),
                    avatar_initials: "RS".to_string(),
                },
                Testimonial {
                    name: "Sofía Ramírez".to_string(),
                    role: "Product Designer".to_string(),
                    quote: "La latencia es increíble, es como estar en la misma sala.".to_string(),
                    avatar_initials: "SR".to_string(),
                },
            ],
            _ => vec![
                Testimonial {
                    name: "Usuario".to_string(),
                    role: "Beta Tester".to_string(),
                    quote: "Excelente herramienta.".to_string(),
                    avatar_initials: "U".to_string(),
                },
            ],
        }
    }

    fn cta_for_domain(&self, domain: &str, name: &str) -> CallToAction {
        match domain {
            "fitness" => CallToAction {
                headline: "Empezá tu transformación hoy".to_string(),
                subtext: "Primer mes gratis, sin compromiso.".to_string(),
                button_label: "Empezar gratis".to_string(),
                button_url: "#signup".to_string(),
            },
            "ecommerce" => CallToAction {
                headline: "Vendé más con menos fricción".to_string(),
                subtext: "Setup en 24 horas, soporte 24/7.".to_string(),
                button_label: "Ver demo".to_string(),
                button_url: "#demo".to_string(),
            },
            "dashboard" | "saas" => CallToAction {
                headline: "Datos que deciden".to_string(),
                subtext: "14 días gratis, cancelá cuando quieras.".to_string(),
                button_label: "Probar gratis".to_string(),
                button_url: "#trial".to_string(),
            },
            "messaging" => CallToAction {
                headline: "Tu equipo, conectado".to_string(),
                subtext: "Primer workspace gratis, 50 miembros incluidos.".to_string(),
                button_label: "Crear workspace".to_string(),
                button_url: "#create".to_string(),
            },
            _ => CallToAction {
                headline: format!("Empezá con {}", name),
                subtext: "Generado con Landing Generator SaaS.".to_string(),
                button_label: "Comenzar".to_string(),
                button_url: "#start".to_string(),
            },
        }
    }

    fn seo_for_domain(&self, domain: &str, name: &str) -> SeoMeta {
        SeoMeta {
            title: format!("{} - Landing Page", name),
            description: self.description_for_domain(domain, name),
            keywords: vec![domain.to_string(), "landing page".to_string(), "saas".to_string()],
            og_title: format!("{} - La mejor solución", name),
            og_description: self.description_for_domain(domain, name),
        }
    }
}

// ============================================================================
// MERCADO PAGO INTEGRATION
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MercadoPagoPreference {
    pub id: String,
    pub init_point: String,
    pub sandbox_init_point: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateSubscriptionRequest {
    pub email: String,
    pub plan: String, // "free" or "pro"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebhookEvent {
    pub id: Option<String>,
    pub topic: Option<String>,
    pub resource: Option<String>,
    pub action: Option<String>,
    pub data: Option<serde_json::Value>,
}

// ============================================================================
// APP STATE
// ============================================================================

#[derive(Clone)]
struct AppState {
    landing_generator: LandingGenerator,
    subscriptions: Arc<Mutex<HashMap<String, String>>>, // email -> plan
}

// ============================================================================
// API HANDLERS
// ============================================================================

async fn generate_landing(
    State(state): State<AppState>,
    Json(blueprint): Json<AppBlueprint>,
) -> Result<Json<LandingSpec>, StatusCode> {
    let spec = state.landing_generator.generate_from_blueprint(&blueprint);
    Ok(Json(spec))
}

async fn export_html(
    State(state): State<AppState>,
    Json(spec): Json<LandingSpec>,
) -> Result<String, StatusCode> {
    let html = state.landing_generator.export_html(&spec);
    Ok(html)
}

async fn create_subscription(
    State(state): State<AppState>,
    Json(req): Json<CreateSubscriptionRequest>,
) -> Result<Json<MercadoPagoPreference>, StatusCode> {
    // Simulación de creación de preferencia Mercado Pago
    // En producción, llamar a la API de Mercado Pago
    let preference_id = format!("pref_{}", uuid::Uuid::new_v4());
    
    Ok(Json(MercadoPagoPreference {
        id: preference_id.clone(),
        init_point: format!("https://mercadopago.com.uy/checkout?preference_id={}", preference_id),
        sandbox_init_point: format!("https://sandbox.mercadopago.com.uy/checkout?preference_id={}", preference_id),
    }))
}

async fn handle_webhook(
    State(state): State<AppState>,
    Json(event): Json<WebhookEvent>,
) -> Result<Json<serde_json::Value>, StatusCode> {
    // Simulación de procesamiento de webhook Mercado Pago
    // En producción, validar firma y procesar estados
    
    info!("Webhook recibido: {:?}", event);
    
    Ok(Json(serde_json::json!({
        "status": "processed",
        "event_id": event.id,
        "action": event.action,
        "timestamp": chrono::Utc::now().to_rfc3339()
    })))
}

async fn health_check() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "status": "healthy",
        "service": "landing-generator-backend",
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

// ============================================================================
// MAIN
// ============================================================================

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_max_level(tracing::Level::INFO)
        .init();

    let app_state = AppState {
        landing_generator: LandingGenerator::new(),
        subscriptions: Arc::new(Mutex::new(HashMap::new())),
    };

    let app = Router::new()
        .route("/api/generate", post(generate_landing))
        .route("/api/export", post(export_html))
        .route("/api/subscription/create", post(create_subscription))
        .route("/api/payments/webhook", post(handle_webhook))
        .route("/health", get(health_check))
        .layer(
            CorsLayer::new()
                .allow_origin(Any)
                .allow_methods([axum::http::Method::GET, axum::http::Method::POST])
                .allow_headers(Any),
        )
        .with_state(app_state);

    let listener = TcpListener::bind("0.0.0.0:3001").await?;
    info!("Landing Generator Backend listening on http://0.0.0.0:3001");

    axum::serve(listener, app).await?;
    Ok(())
}
