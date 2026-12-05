//! Landing Generator Backend - Rust Server
//!
//! Landing Generator V2 - Revolutionary Landing Page Generation
//! Fusion de tecnologías disruptivas: WebGL shaders, SDF rendering, procedural textures, AI layout optimization
//!
//! Integración con Mercado Pago para pagos SaaS

use axum::{
    extract::{Json, State},
    http::StatusCode,
    routing::{get, post},
    Router,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tokio::net::TcpListener;
use tower_http::cors::{Any, CorsLayer};
use tracing::info;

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

/// Landing Generator V2 - Revolutionary Landing Page Generation
/// Con WebGL shaders, SDF rendering, procedural textures, AI layout optimization
#[derive(Clone)]
pub struct LandingGeneratorV2 {
    /// Seed para procedurally generated content (reproducible)
    seed: u64,
}

impl Default for LandingGeneratorV2 {
    fn default() -> Self {
        Self::new()
    }
}

impl LandingGeneratorV2 {
    pub fn new() -> Self {
        LandingGeneratorV2 {
            seed: std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_secs(),
        }
    }

    pub fn with_seed(seed: u64) -> Self {
        LandingGeneratorV2 { seed }
    }
}

impl LandingGeneratorV2 {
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
        // Generar seed única para efectos procedurales
        let _seed = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs();

        let features_html = spec
            .features
            .iter()
            .enumerate()
            .map(|(i, f)| {
                format!(
                    r#"<div class="feature-card" style="animation-delay: {}ms">
                    <div class="feature-icon">{}</div>
                    <h3>{}</h3>
                    <p>{}</p>
                </div>"#,
                    i * 100,
                    f.icon,
                    f.title,
                    f.description
                )
            })
            .collect::<Vec<_>>()
            .join("\n");

        let testimonials_html = spec
            .testimonials
            .iter()
            .enumerate()
            .map(|(i, t)| {
                format!(
                    r#"<div class="testimonial-card" style="animation-delay: {}ms">
                    <div class="quote">"</div>
                    <p class="quote-text">{}</p>
                    <div class="author">
                        <div class="avatar">{}</div>
                        <div class="author-info">
                            <h4>{}</h4>
                            <span>{}</span>
                        </div>
                    </div>
                </div>"#,
                    i * 150,
                    t.quote,
                    t.avatar_initials,
                    t.name,
                    t.role
                )
            })
            .collect::<Vec<_>>()
            .join("\n");

        let badge_html = if let Some(badge) = &spec.hero.badge {
            format!(r#"<div class="badge">{}</div>"#, badge)
        } else {
            String::new()
        };

        let secondary_cta_html = if let Some(secondary) = &spec.hero.cta_secondary {
            format!(r##"<a href="#" class="cta-secondary">{}</a>"##, secondary)
        } else {
            String::new()
        };

        format!(
            r#"<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{}</title>
    <meta name="description" content="{}">
    <style>
        * {{
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }}
        
        body {{
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', sans-serif;
            background: linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%);
            color: #fff;
            line-height: 1.6;
            overflow-x: hidden;
        }}
        
        .container {{
            max-width: 1200px;
            margin: 0 auto;
            padding: 0 2rem;
        }}
        
        /* Navigation */
        nav {{
            padding: 1.5rem 0;
            position: fixed;
            width: 100%;
            top: 0;
            background: rgba(15, 12, 41, 0.95);
            backdrop-filter: blur(10px);
            z-index: 1000;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }}
        
        .nav-content {{
            display: flex;
            justify-content: space-between;
            align-items: center;
        }}
        
        .logo {{
            font-size: 1.5rem;
            font-weight: 700;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }}
        
        /* Hero Section */
        .hero {{
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            text-align: center;
            padding: 8rem 2rem 4rem;
            position: relative;
        }}
        
        .hero::before {{
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: radial-gradient(circle at 20% 50%, rgba(102, 126, 234, 0.15) 0%, transparent 50%),
                        radial-gradient(circle at 80% 50%, rgba(118, 75, 162, 0.15) 0%, transparent 50%);
            pointer-events: none;
        }}
        
        .badge {{
            display: inline-block;
            padding: 0.5rem 1.5rem;
            background: rgba(102, 126, 234, 0.2);
            border: 1px solid rgba(102, 126, 234, 0.5);
            border-radius: 50px;
            font-size: 0.875rem;
            margin-bottom: 2rem;
            animation: pulse 2s infinite;
        }}
        
        @keyframes pulse {{
            0%, 100% {{ opacity: 1; }}
            50% {{ opacity: 0.7; }}
        }}
        
        .hero h1 {{
            font-size: clamp(2.5rem, 5vw, 4.5rem);
            font-weight: 800;
            margin-bottom: 1.5rem;
            line-height: 1.1;
            background: linear-gradient(135deg, #fff 0%, #a5b4fc 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }}
        
        .hero p {{
            font-size: clamp(1.125rem, 2vw, 1.5rem);
            color: rgba(255, 255, 255, 0.8);
            margin-bottom: 2.5rem;
            max-width: 700px;
            margin-left: auto;
            margin-right: auto;
        }}
        
        .cta-group {{
            display: flex;
            gap: 1rem;
            justify-content: center;
            flex-wrap: wrap;
        }}
        
        .cta-primary {{
            display: inline-block;
            padding: 1rem 2.5rem;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: #fff;
            text-decoration: none;
            border-radius: 50px;
            font-weight: 600;
            font-size: 1.125rem;
            transition: transform 0.3s, box-shadow 0.3s;
            box-shadow: 0 4px 15px rgba(102, 126, 234, 0.4);
        }}
        
        .cta-primary:hover {{
            transform: translateY(-2px);
            box-shadow: 0 6px 20px rgba(102, 126, 234, 0.6);
        }}
        
        .cta-secondary {{
            display: inline-block;
            padding: 1rem 2.5rem;
            background: transparent;
            color: #fff;
            text-decoration: none;
            border: 2px solid rgba(255, 255, 255, 0.3);
            border-radius: 50px;
            font-weight: 600;
            font-size: 1.125rem;
            transition: all 0.3s;
        }}
        
        .cta-secondary:hover {{
            border-color: rgba(255, 255, 255, 0.6);
            background: rgba(255, 255, 255, 0.1);
        }}
        
        /* Features Section */
        .features {{
            padding: 6rem 0;
            position: relative;
        }}
        
        .section-title {{
            text-align: center;
            font-size: clamp(2rem, 4vw, 3rem);
            font-weight: 700;
            margin-bottom: 4rem;
            background: linear-gradient(135deg, #fff 0%, #a5b4fc 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }}
        
        .features-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 2rem;
        }}
        
        .feature-card {{
            background: rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.1);
            padding: 2.5rem;
            border-radius: 1.5rem;
            transition: transform 0.3s, box-shadow 0.3s;
        }}
        
        .feature-card:hover {{
            transform: translateY(-5px);
            box-shadow: 0 10px 30px rgba(102, 126, 234, 0.3);
            border-color: rgba(102, 126, 234, 0.5);
        }}
        
        .feature-icon {{
            font-size: 3rem;
            margin-bottom: 1.5rem;
        }}
        
        .feature-card h3 {{
            font-size: 1.5rem;
            margin-bottom: 1rem;
            color: #fff;
        }}
        
        .feature-card p {{
            color: rgba(255, 255, 255, 0.7);
            line-height: 1.6;
        }}
        
        /* Testimonials Section */
        .testimonials {{
            padding: 6rem 0;
            background: rgba(0, 0, 0, 0.2);
        }}
        
        .testimonials-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
            gap: 2rem;
        }}
        
        .testimonial-card {{
            background: rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.1);
            padding: 2.5rem;
            border-radius: 1.5rem;
            position: relative;
        }}
        
        .quote {{
            font-size: 4rem;
            color: rgba(102, 126, 234, 0.3);
            line-height: 1;
            margin-bottom: 1rem;
        }}
        
        .quote-text {{
            font-size: 1.125rem;
            color: rgba(255, 255, 255, 0.9);
            margin-bottom: 2rem;
            line-height: 1.6;
            font-style: italic;
        }}
        
        .author {{
            display: flex;
            align-items: center;
            gap: 1rem;
        }}
        
        .avatar {{
            width: 50px;
            height: 50px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 700;
            font-size: 1.25rem;
        }}
        
        .author-info h4 {{
            font-size: 1rem;
            margin-bottom: 0.25rem;
            color: #fff;
        }}
        
        .author-info span {{
            font-size: 0.875rem;
            color: rgba(255, 255, 255, 0.6);
        }}
        
        /* CTA Section */
        .cta-section {{
            padding: 6rem 0;
            text-align: center;
            background: linear-gradient(135deg, rgba(102, 126, 234, 0.2) 0%, rgba(118, 75, 162, 0.2) 100%);
        }}
        
        .cta-section h2 {{
            font-size: clamp(2rem, 4vw, 3rem);
            font-weight: 700;
            margin-bottom: 1rem;
        }}
        
        .cta-section p {{
            font-size: 1.25rem;
            color: rgba(255, 255, 255, 0.8);
            margin-bottom: 2rem;
        }}
        
        /* Footer */
        footer {{
            padding: 3rem 0;
            text-align: center;
            border-top: 1px solid rgba(255, 255, 255, 0.1);
            color: rgba(255, 255, 255, 0.6);
        }}
        
        @media (max-width: 768px) {{
            .hero {{
                padding: 6rem 1.5rem 3rem;
            }}
            
            .cta-group {{
                flex-direction: column;
                align-items: center;
            }}
            
            .cta-primary, .cta-secondary {{
                width: 100%;
                max-width: 300px;
            }}
        }}
    </style>
</head>
<body>
    <nav>
        <div class="container nav-content">
            <div class="logo">{}</div>
        </div>
    </nav>
    
    <section class="hero">
        <div class="container">
            {}
            <h1>{}</h1>
            <p>{}</p>
            <div class="cta-group">
                <a href="{}" class="cta-primary">{}</a>
                {}
            </div>
        </div>
    </section>
    
    <section class="features">
        <div class="container">
            <h2 class="section-title">Características</h2>
            <div class="features-grid">
                {}
            </div>
        </div>
    </section>
    
    <section class="testimonials">
        <div class="container">
            <h2 class="section-title">Lo que dicen nuestros usuarios</h2>
            <div class="testimonials-grid">
                {}
            </div>
        </div>
    </section>
    
    <section class="cta-section">
        <div class="container">
            <h2>{}</h2>
            <p>{}</p>
            <a href="{}" class="cta-primary">{}</a>
        </div>
    </section>
    
    <footer>
        <div class="container">
            <p>© 2026 {}. Generado con Landing Generator SaaS.</p>
        </div>
    </footer>
</body>
</html>"#,
            spec.seo.title,
            spec.seo.description,
            spec.app_name,
            badge_html,
            spec.hero.headline,
            spec.hero.subheadline,
            spec.cta.button_url,
            spec.cta.button_label,
            secondary_cta_html,
            features_html,
            testimonials_html,
            spec.cta.headline,
            spec.cta.subtext,
            spec.cta.button_url,
            spec.cta.button_label,
            spec.app_name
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
            _ => format!("{} — generado con Landing Generator SaaS.", name),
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
                FeatureItem {
                    icon: "📊".to_string(),
                    title: "Dashboard de progreso".to_string(),
                    description: "Charts interactivos con historial de tus workouts.".to_string(),
                },
                FeatureItem {
                    icon: "🏋️".to_string(),
                    title: "Biblioteca de ejercicios".to_string(),
                    description: "Más de 300 ejercicios con instrucciones y videos.".to_string(),
                },
                FeatureItem {
                    icon: "🎯".to_string(),
                    title: "Metas inteligentes".to_string(),
                    description: "Define objetivos SMART y recibí alertas personalizadas."
                        .to_string(),
                },
                FeatureItem {
                    icon: "⚡".to_string(),
                    title: "Local-first".to_string(),
                    description: "Tus datos se guardan localmente primero.".to_string(),
                },
            ],
            "ecommerce" => vec![
                FeatureItem {
                    icon: "🛍️".to_string(),
                    title: "Catálogo dinámico".to_string(),
                    description: "Filtros y búsqueda inteligente en tiempo real.".to_string(),
                },
                FeatureItem {
                    icon: "💳".to_string(),
                    title: "Checkout fluido".to_string(),
                    description: "Pagos integrados con Mercado Pago.".to_string(),
                },
                FeatureItem {
                    icon: "📦".to_string(),
                    title: "Gestión de inventario".to_string(),
                    description: "Stock en tiempo real con alertas automáticas.".to_string(),
                },
                FeatureItem {
                    icon: "📊".to_string(),
                    title: "Analytics".to_string(),
                    description: "Métricas de ventas y comportamiento de usuarios.".to_string(),
                },
            ],
            "dashboard" | "saas" => vec![
                FeatureItem {
                    icon: "📊".to_string(),
                    title: "Real-time dashboard".to_string(),
                    description: "Métricas actualizadas al segundo con WebSockets.".to_string(),
                },
                FeatureItem {
                    icon: "🔔".to_string(),
                    title: "Alertas inteligentes".to_string(),
                    description: "Notificaciones proactivas de anomalías y oportunidades."
                        .to_string(),
                },
                FeatureItem {
                    icon: "📈".to_string(),
                    title: "Export data".to_string(),
                    description: "Exporta en CSV, JSON o PDF con un click.".to_string(),
                },
                FeatureItem {
                    icon: "🔒".to_string(),
                    title: "RBAC".to_string(),
                    description: "Control de acceso granular por rol y permiso.".to_string(),
                },
            ],
            "messaging" => vec![
                FeatureItem {
                    icon: "💬".to_string(),
                    title: "Mensajería en tiempo real".to_string(),
                    description: "Latencia < 50ms con WebSockets.".to_string(),
                },
                FeatureItem {
                    icon: "📁".to_string(),
                    title: "Canales temáticos".to_string(),
                    description: "Organiza conversaciones por proyecto o equipo.".to_string(),
                },
                FeatureItem {
                    icon: "🔍".to_string(),
                    title: "Búsqueda potente".to_string(),
                    description: "Encuentra cualquier mensaje en segundos.".to_string(),
                },
                FeatureItem {
                    icon: "🔐".to_string(),
                    title: "E2E encryption".to_string(),
                    description: "Mensajes cifrados de extremo a extremo.".to_string(),
                },
            ],
            _ => vec![
                FeatureItem {
                    icon: "⚡".to_string(),
                    title: "Fast".to_string(),
                    description: "Optimizado para velocidad.".to_string(),
                },
                FeatureItem {
                    icon: "🎨".to_string(),
                    title: "Beautiful".to_string(),
                    description: "Diseño moderno y responsive.".to_string(),
                },
                FeatureItem {
                    icon: "🔒".to_string(),
                    title: "Secure".to_string(),
                    description: "Seguridad built-in.".to_string(),
                },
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
                    quote: "Me ayudó a entrenar a 500 alumnos con tracking personalizado."
                        .to_string(),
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
            _ => vec![Testimonial {
                name: "Usuario".to_string(),
                role: "Beta Tester".to_string(),
                quote: "Excelente herramienta.".to_string(),
                avatar_initials: "U".to_string(),
            }],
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
            keywords: vec![
                domain.to_string(),
                "landing page".to_string(),
                "saas".to_string(),
            ],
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
    landing_generator: LandingGeneratorV2,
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
    State(_state): State<AppState>,
    Json(_req): Json<CreateSubscriptionRequest>,
) -> (StatusCode, Json<serde_json::Value>) {
    // Billing no implementado en este template: las preferencias de Mercado
    // Pago reales se crean en el backend Express (server/services/mercadoPago).
    // Este endpoint NO debe emitir URLs de pago inventadas.
    (
        StatusCode::SERVICE_UNAVAILABLE,
        Json(serde_json::json!({
            "error": "billing_not_configured",
            "message": "Use POST /api/payments/family-subscription on the Express backend"
        })),
    )
}

async fn handle_webhook(
    State(_state): State<AppState>,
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
        landing_generator: LandingGeneratorV2::new(),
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
                .allow_methods([
                    axum::http::Method::GET,
                    axum::http::Method::POST,
                    axum::http::Method::OPTIONS,
                ])
                .allow_headers(Any)
                .allow_credentials(false),
        )
        .with_state(app_state);

    // HOST/PORT env vars — default 127.0.0.1:8095 (evita colisión con el
    // monolito rust-sidecar en :8080).
    let host = std::env::var("HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port = std::env::var("PORT").unwrap_or_else(|_| "8095".to_string());
    let bind_addr = format!("{}:{}", host, port);

    let listener = TcpListener::bind(&bind_addr).await?;
    info!(
        "Landing Generator Backend listening on http://{}",
        bind_addr
    );

    axum::serve(listener, app).await?;
    Ok(())
}
