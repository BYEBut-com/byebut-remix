//! Content Generation Engine - Motor de Generación de Contenido
//!
//! Este sistema genera contenido optimizado para redes sociales con:
//! - Integración automática con Legal Compliance
//! - Detección de tendencias por plataforma
//! - Optimización de engagement y conversión
//! - Aprendizaje de resultados

use chrono::{DateTime, Timelike, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use tracing::{info, warn};
use uuid::Uuid;

use crate::modules::legal_compliance_engine::{
    ContentType as LegalContentType, LegalComplianceEngine, Platform as LegalPlatform,
};

/// Idea de contenido generada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContentIdea {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub platform: Platform,
    pub content_type: ContentType,
    pub title: String,
    pub description: String,
    pub content: String,
    pub hashtags: Vec<String>,
    pub optimal_posting_time: DateTime<Utc>,
    pub estimated_engagement_pct: f64,
    pub estimated_conversion_pct: f64,
    pub compliance_check: ComplianceResult,
    pub tone: ContentTone,
    pub target_audience: TargetAudience,
    pub call_to_action: String,
    pub media_suggestions: Vec<MediaSuggestion>,
}

/// Plataforma de contenido
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash, Copy)]
#[serde(rename_all = "snake_case")]
pub enum Platform {
    WhatsApp,
    YouTube,
    TikTok,
    Instagram,
    LinkedIn,
    X,
    Facebook,
    Discord,
    Telegram,
    Twitch,
}

/// Tipo de contenido
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ContentType {
    Post,
    Story,
    Reel,
    Tweet,
    Thread,
    Video,
    Carousel,
    Article,
    Announcement,
    Tutorial,
}

/// Tono de contenido
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ContentTone {
    Professional,
    Casual,
    Educational,
    Inspirational,
    Humorous,
    Urgent,
    Celebratory,
}

/// Audiencia objetivo
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TargetAudience {
    Parents,
    Enterprises,
    Schools,
    Governments,
    Healthcare,
    General,
    Developers,
    Investors,
}

/// Landing copy tone (Phase 2 - T6)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LandingCopyTone {
    Professional,
    Casual,
    Inspirational,
    Urgent,
    Playful,
}

/// Landing copy for different sections
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LandingCopy {
    pub hero_headline: String,
    pub hero_subheadline: String,
    pub cta_primary: String,
    pub cta_secondary: Option<String>,
    pub features_copy: Vec<FeatureCopy>,
    pub testimonial_quote: String,
    pub cta_section_headline: String,
    pub cta_section_subtext: String,
    /// Whether this was generated with LLM
    pub generated_with_llm: bool,
}

/// Feature copy for landing page
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeatureCopy {
    pub title: String,
    pub description: String,
}

/// Sugerencia de media
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaSuggestion {
    pub media_type: MediaType,
    pub description: String,
    pub optional: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MediaType {
    Image,
    Video,
    Audio,
    Carousel,
    Infographic,
    Gif,
}

/// Resultado de compliance
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceResult {
    pub is_compliant: bool,
    pub disclaimers: Vec<String>,
    pub warnings: Vec<String>,
    pub suggestions: Vec<String>,
}

/// Trend detectado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Trend {
    pub id: Uuid,
    pub platform: Platform,
    pub trend_name: String,
    pub description: String,
    pub relevance_score: f64,
    pub hashtag: String,
    pub optimal_format: ContentType,
    pub estimated_viral_potential: f64,
    pub expires_at: DateTime<Utc>,
}

/// Historial de contenido generado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContentHistory {
    pub id: Uuid,
    pub content_idea_id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub posted: bool,
    pub actual_engagement: Option<f64>,
    pub actual_conversion: Option<f64>,
    pub feedback: Option<String>,
}

/// Content Generation Engine
pub struct ContentGenerationEngine {
    legal_compliance: Arc<LegalComplianceEngine>,
    trends: Arc<RwLock<Vec<Trend>>>,
    content_history: Arc<RwLock<Vec<ContentHistory>>>,
    platform_characteristics: Arc<RwLock<HashMap<Platform, PlatformCharacteristics>>>,
}

/// Características de plataforma
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformCharacteristics {
    pub max_length: usize,
    pub optimal_posting_times: Vec<String>, // "09:00", "18:00"
    pub best_content_types: Vec<ContentType>,
    pub tone_preference: Vec<ContentTone>,
    pub hashtag_strategy: HashtagStrategy,
    pub engagement_factor: f64,
    pub conversion_factor: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HashtagStrategy {
    Minimal,   // 3-5 hashtags
    Moderate,  // 5-10 hashtags
    Extensive, // 10-20 hashtags
    Trending,  // Usar trending hashtags
}

/// Trait para LLM client
#[async_trait::async_trait]
pub trait LLMClient: Send + Sync {
    async fn generate_completion(&self, prompt: &str) -> Result<String, String>;
}

impl ContentGenerationEngine {
    pub fn new(legal_compliance: Arc<LegalComplianceEngine>) -> Self {
        Self::with_llm_client(legal_compliance, None)
    }

    pub fn with_llm_client(
        legal_compliance: Arc<LegalComplianceEngine>,
        _llm_client: Option<Arc<dyn LLMClient>>,
    ) -> Self {
        // Note: LLM client parameter is reserved for future implementation with async-trait crate
        let mut platform_characteristics = HashMap::new();

        // LinkedIn characteristics
        platform_characteristics.insert(
            Platform::LinkedIn,
            PlatformCharacteristics {
                max_length: 3000,
                optimal_posting_times: vec![
                    "09:00".to_string(),
                    "12:00".to_string(),
                    "17:00".to_string(),
                ],
                best_content_types: vec![
                    ContentType::Post,
                    ContentType::Article,
                    ContentType::Carousel,
                ],
                tone_preference: vec![ContentTone::Professional, ContentTone::Educational],
                hashtag_strategy: HashtagStrategy::Minimal,
                engagement_factor: 0.7,
                conversion_factor: 0.85,
            },
        );

        // TikTok characteristics
        platform_characteristics.insert(
            Platform::TikTok,
            PlatformCharacteristics {
                max_length: 150,
                optimal_posting_times: vec!["19:00".to_string(), "21:00".to_string()],
                best_content_types: vec![ContentType::Video, ContentType::Reel],
                tone_preference: vec![
                    ContentTone::Casual,
                    ContentTone::Humorous,
                    ContentTone::Inspirational,
                ],
                hashtag_strategy: HashtagStrategy::Extensive,
                engagement_factor: 0.95,
                conversion_factor: 0.4,
            },
        );

        // YouTube characteristics
        platform_characteristics.insert(
            Platform::YouTube,
            PlatformCharacteristics {
                max_length: 5000,
                optimal_posting_times: vec!["14:00".to_string(), "18:00".to_string()],
                best_content_types: vec![ContentType::Video, ContentType::Tutorial],
                tone_preference: vec![ContentTone::Educational, ContentTone::Professional],
                hashtag_strategy: HashtagStrategy::Moderate,
                engagement_factor: 0.8,
                conversion_factor: 0.75,
            },
        );

        // Instagram characteristics
        platform_characteristics.insert(
            Platform::Instagram,
            PlatformCharacteristics {
                max_length: 2200,
                optimal_posting_times: vec!["11:00".to_string(), "19:00".to_string()],
                best_content_types: vec![
                    ContentType::Reel,
                    ContentType::Story,
                    ContentType::Carousel,
                ],
                tone_preference: vec![ContentTone::Inspirational, ContentTone::Casual],
                hashtag_strategy: HashtagStrategy::Extensive,
                engagement_factor: 0.9,
                conversion_factor: 0.6,
            },
        );

        // X (Twitter) characteristics
        platform_characteristics.insert(
            Platform::X,
            PlatformCharacteristics {
                max_length: 280,
                optimal_posting_times: vec![
                    "08:00".to_string(),
                    "12:00".to_string(),
                    "18:00".to_string(),
                ],
                best_content_types: vec![ContentType::Tweet, ContentType::Thread],
                tone_preference: vec![ContentTone::Casual, ContentTone::Professional],
                hashtag_strategy: HashtagStrategy::Moderate,
                engagement_factor: 0.85,
                conversion_factor: 0.5,
            },
        );

        // WhatsApp characteristics
        platform_characteristics.insert(
            Platform::WhatsApp,
            PlatformCharacteristics {
                max_length: 1000,
                optimal_posting_times: vec!["10:00".to_string(), "15:00".to_string()],
                best_content_types: vec![ContentType::Post, ContentType::Announcement],
                tone_preference: vec![ContentTone::Casual, ContentTone::Inspirational],
                hashtag_strategy: HashtagStrategy::Minimal,
                engagement_factor: 0.75,
                conversion_factor: 0.8,
            },
        );

        Self {
            legal_compliance,
            trends: Arc::new(RwLock::new(Vec::new())),
            content_history: Arc::new(RwLock::new(Vec::new())),
            platform_characteristics: Arc::new(RwLock::new(platform_characteristics)),
        }
    }

    /// Detectar trend en plataforma
    pub fn detect_trend(&self, platform: Platform, trend_name: String) -> Result<Trend, String> {
        let characteristics = self
            .platform_characteristics
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;

        let platform_char = characteristics
            .get(&platform)
            .ok_or_else(|| format!("Platform not found: {:?}", platform))?;

        let trend = Trend {
            id: Uuid::new_v4(),
            platform,
            trend_name: trend_name.clone(),
            description: format!("Trending topic detected: {}", trend_name),
            relevance_score: 0.8,
            hashtag: format!("#{}", trend_name.replace(" ", "").to_lowercase()),
            optimal_format: platform_char
                .best_content_types
                .first()
                .cloned()
                .unwrap_or(ContentType::Post),
            estimated_viral_potential: platform_char.engagement_factor * 0.9,
            expires_at: Utc::now() + chrono::Duration::days(7),
        };

        let mut trends = self
            .trends
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;
        trends.push(trend.clone());

        Ok(trend)
    }

    /// Generar idea de contenido
    pub async fn generate_content_idea(
        &self,
        platform: Platform,
        topic: String,
        target_audience: TargetAudience,
        tone: ContentTone,
    ) -> Result<ContentIdea, String> {
        let characteristics = self
            .platform_characteristics
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;

        let platform_char = characteristics
            .get(&platform)
            .ok_or_else(|| format!("Platform not found: {:?}", platform))?;

        // Generar contenido usando template (LLM integration puede agregarse más adelante)
        let content = self.generate_template_content(
            &platform,
            &topic,
            &target_audience,
            &tone,
            platform_char,
        )?;

        // Generar hashtags
        let hashtags = self.generate_hashtags(&platform, &topic, platform_char)?;

        // Calcular tiempos óptimos
        let optimal_posting_time = self.calculate_optimal_posting_time(platform_char)?;

        // Verificar compliance legal
        let compliance_check = self.check_compliance(&content, &platform, &target_audience)?;

        // Calcular métricas estimadas
        let estimated_engagement_pct = platform_char.engagement_factor * 100.0;
        let estimated_conversion_pct = platform_char.conversion_factor * 100.0;

        // Generar CTA
        let call_to_action = self.generate_call_to_action(&target_audience, &platform)?;

        // Generar sugerencias de media
        let media_suggestions = self.generate_media_suggestions(&platform, platform_char)?;

        Ok(ContentIdea {
            id: Uuid::new_v4(),
            timestamp: Utc::now(),
            platform,
            content_type: platform_char
                .best_content_types
                .first()
                .cloned()
                .unwrap_or(ContentType::Post),
            title: self.generate_title(&topic, &platform, &tone),
            description: format!("Content for {platform:?} about {topic}"),
            content,
            hashtags,
            optimal_posting_time,
            estimated_engagement_pct,
            estimated_conversion_pct,
            compliance_check,
            tone,
            target_audience,
            call_to_action,
            media_suggestions,
        })
    }

    /// Generar contenido basado en trend
    pub async fn generate_trend_content(
        &self,
        trend_id: Uuid,
        target_audience: TargetAudience,
        tone: ContentTone,
    ) -> Result<ContentIdea, String> {
        let (platform, trend_name) = {
            let trends = self
                .trends
                .read()
                .map_err(|e| format!("Lock error: {}", e))?;

            let trend = trends
                .iter()
                .find(|t| t.id == trend_id)
                .ok_or_else(|| format!("Trend not found: {}", trend_id))?;
            (trend.platform, trend.trend_name.clone())
        };

        self.generate_content_idea(platform, trend_name, target_audience, tone)
            .await
    }

    /// Generar contenido basado en template
    fn generate_template_content(
        &self,
        platform: &Platform,
        topic: &str,
        target_audience: &TargetAudience,
        _tone: &ContentTone,
        _characteristics: &PlatformCharacteristics,
    ) -> Result<String, String> {
        let audience = format!("{target_audience:?}");
        let content = match platform {
            Platform::LinkedIn => {
                format!(
                    "🚀 Transformamos el tiempo de pantalla en tiempo que importa 💫

ByeBut ayuda a {} a mejorar bienestar digital a través de herramientas que priorizan tiempo de calidad, no control restrictivo.

{} se puede resolver de manera diferente.

#DigitalWellbeing #Productivity #ByeBut",
                    audience,
                    topic
                )
            }
            Platform::TikTok => {
                format!(
                    "POV: Cuando descubres que hay una mejor manera de manejar {} 🎯

{} es más fácil de lo que pensabas.

#{} #DigitalWellbeing #FYP",
                    audience,
                    topic,
                    topic.replace(" ", "")
                )
            }
            Platform::YouTube => {
                format!(
                    "En este video exploramos cómo {} puede transformar tu enfoque digital.

Topics cubiertos:
- {}
- Bienestar digital
- Tiempo de calidad

Suscríbete para más contenido sobre tecnología y bienestar!",
                    audience, topic
                )
            }
            Platform::Instagram => {
                format!(
                    "✨ {} redefinido

{} no tiene que ser complicado.

ByeBut hace que sea fácil y efectivo.

#{} #DigitalWellbeing #ByeBut",
                    audience,
                    topic,
                    topic.replace(" ", "")
                )
            }
            Platform::X => {
                format!(
                    "{} es más fácil con ByeBut. Transformamos tiempo de pantalla en tiempo que importa. 🎯 #{} #DigitalWellbeing",
                    topic,
                    topic.replace(" ", "")
                )
            }
            Platform::WhatsApp => {
                format!(
                    "💡 Tip del día: {}

{} puede mejorarse con las herramientas correctas.

ByeBut - Cada hora sin pantallas, algo crece.",
                    topic, audience
                )
            }
            _ => {
                format!(
                    "Sobre {}: ByeBut ayuda a transformar el tiempo de pantalla en tiempo que importa.",
                    topic
                )
            }
        };

        Ok(content)
    }

    /// Generar hashtags
    fn generate_hashtags(
        &self,
        _platform: &Platform,
        topic: &str,
        characteristics: &PlatformCharacteristics,
    ) -> Result<Vec<String>, String> {
        let base_hashtags = vec![
            "#DigitalWellbeing".to_string(),
            "#ByeBut".to_string(),
            "#ScreenTime".to_string(),
        ];

        let topic_hashtag = format!("#{}", topic.replace(" ", ""));
        let mut hashtags = base_hashtags;
        hashtags.push(topic_hashtag);

        match characteristics.hashtag_strategy {
            HashtagStrategy::Minimal => {
                hashtags.truncate(5);
            }
            HashtagStrategy::Moderate => {
                hashtags.truncate(10);
            }
            HashtagStrategy::Extensive => {
                // Agregar hashtags de tendencia simulados
                hashtags.push("#Productivity".to_string());
                hashtags.push("#FamilyTime".to_string());
                hashtags.push("#Wellness".to_string());
                hashtags.push("#Tech".to_string());
                hashtags.push("#Innovation".to_string());
            }
            HashtagStrategy::Trending => {
                hashtags.push("#Trending".to_string());
                hashtags.push("#Viral".to_string());
            }
        }

        Ok(hashtags)
    }

    /// Calcular tiempo óptimo de posting
    fn calculate_optimal_posting_time(
        &self,
        characteristics: &PlatformCharacteristics,
    ) -> Result<DateTime<Utc>, String> {
        let optimal_time = characteristics
            .optimal_posting_times
            .first()
            .ok_or_else(|| "No optimal posting times configured".to_string())?;

        let today = Utc::now();
        let hour_part: Vec<&str> = optimal_time.split(':').collect();
        let hour: u32 = hour_part.first().and_then(|h| h.parse().ok()).unwrap_or(12);

        // Create a simple datetime with the specified hour
        let optimal_date = today
            .with_hour(hour)
            .unwrap_or(today)
            .with_minute(0)
            .unwrap_or(today)
            .with_second(0)
            .unwrap_or(today);

        Ok(optimal_date)
    }

    /// Verificar compliance legal
    fn check_compliance(
        &self,
        content: &str,
        platform: &Platform,
        _target_audience: &TargetAudience,
    ) -> Result<ComplianceResult, String> {
        let legal_platform = match platform {
            Platform::WhatsApp => LegalPlatform::WhatsApp,
            Platform::YouTube => LegalPlatform::YouTube,
            Platform::TikTok => LegalPlatform::TikTok,
            Platform::Instagram => LegalPlatform::Instagram,
            Platform::LinkedIn => LegalPlatform::LinkedIn,
            Platform::X => LegalPlatform::X,
            Platform::Facebook => LegalPlatform::Facebook,
            Platform::Discord => LegalPlatform::Discord,
            Platform::Telegram => LegalPlatform::Telegram,
            Platform::Twitch => LegalPlatform::Twitch,
        };

        let legal_content_type = LegalContentType::SocialMediaPost;

        let result =
            self.legal_compliance
                .check_compliance(content, legal_content_type, legal_platform)?;

        Ok(ComplianceResult {
            is_compliant: result.is_compliant,
            disclaimers: result.disclaimers,
            warnings: result.warnings,
            suggestions: result.suggestions,
        })
    }

    /// Generar título
    fn generate_title(&self, topic: &str, platform: &Platform, tone: &ContentTone) -> String {
        match (platform, tone) {
            (Platform::LinkedIn, ContentTone::Professional) => {
                format!("Transformando {} en valor real", topic)
            }
            (Platform::TikTok, ContentTone::Casual) => {
                format!("POV: {} es más fácil de lo que pensabas", topic)
            }
            (Platform::YouTube, ContentTone::Educational) => {
                format!("Cómo {} puede cambiar tu enfoque digital", topic)
            }
            _ => {
                format!("{} con ByeBut", topic)
            }
        }
    }

    /// Generar call-to-action
    fn generate_call_to_action(
        &self,
        target_audience: &TargetAudience,
        platform: &Platform,
    ) -> Result<String, String> {
        let cta = match (target_audience, platform) {
            (TargetAudience::Enterprises, Platform::LinkedIn) => {
                "¿Listo para transformar el bienestar digital de tu empresa? Contáctanos para una demo.".to_string()
            },
            (TargetAudience::Parents, Platform::Instagram) => {
                "Descubre cómo ByeBut puede ayudar a tu familia. Link en bio 👇".to_string()
            },
            (TargetAudience::General, Platform::TikTok) => {
                "Prueba ByeByut y transforma tu tiempo de pantalla. Link en bio 🔗".to_string()
            },
            _ => {
                "ByeBut - Cada hora sin pantallas, algo crece. Más información en byebut.com".to_string()
            },
        };

        Ok(cta)
    }

    /// Generar sugerencias de media
    fn generate_media_suggestions(
        &self,
        platform: &Platform,
        _characteristics: &PlatformCharacteristics,
    ) -> Result<Vec<MediaSuggestion>, String> {
        let suggestions = match platform {
            Platform::TikTok | Platform::YouTube => {
                vec![
                    MediaSuggestion {
                        media_type: MediaType::Video,
                        description: "Short video showcasing the topic with engaging visuals"
                            .to_string(),
                        optional: false,
                    },
                    MediaSuggestion {
                        media_type: MediaType::Gif,
                        description: "Animated text overlay for key points".to_string(),
                        optional: true,
                    },
                ]
            }
            Platform::Instagram => {
                vec![
                    MediaSuggestion {
                        media_type: MediaType::Image,
                        description: "High-quality lifestyle image with overlay text".to_string(),
                        optional: false,
                    },
                    MediaSuggestion {
                        media_type: MediaType::Carousel,
                        description: "Multiple slides explaining the topic in detail".to_string(),
                        optional: true,
                    },
                ]
            }
            Platform::LinkedIn => {
                vec![
                    MediaSuggestion {
                        media_type: MediaType::Infographic,
                        description: "Professional infographic with data visualization".to_string(),
                        optional: true,
                    },
                    MediaSuggestion {
                        media_type: MediaType::Image,
                        description: "Professional photo related to the topic".to_string(),
                        optional: true,
                    },
                ]
            }
            _ => {
                vec![]
            }
        };

        Ok(suggestions)
    }

    /// Registrar contenido posteado para aprendizaje
    pub fn register_content_posted(
        &self,
        content_idea_id: Uuid,
        actual_engagement: f64,
        actual_conversion: f64,
        feedback: Option<String>,
    ) -> Result<(), String> {
        let history = ContentHistory {
            id: Uuid::new_v4(),
            content_idea_id,
            timestamp: Utc::now(),
            posted: true,
            actual_engagement: Some(actual_engagement),
            actual_conversion: Some(actual_conversion),
            feedback,
        };

        let mut content_history = self
            .content_history
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;
        content_history.push(history);

        Ok(())
    }

    /// Obtener trends activos
    pub fn get_active_trends(&self) -> Result<Vec<Trend>, String> {
        let trends = self
            .trends
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(trends.clone())
    }

    /// Obtener historial de contenido
    pub fn get_content_history(&self) -> Result<Vec<ContentHistory>, String> {
        let history = self
            .content_history
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(history.clone())
    }

    // ============================================================================
    // LANDING COPY GENERATION (Phase 2 - T6)
    // ============================================================================

    /// Generate creative copywriting for landing page sections
    /// Part of Phase 2 - Landing Generation Disruption Strategy
    pub async fn generate_landing_copy(
        &self,
        app_name: &str,
        domain: &str,
        features: &[String],
        tone: LandingCopyTone,
    ) -> Result<LandingCopy, String> {
        info!(
            "[ContentGenerationEngine] Generating landing copy for: {} ({})",
            app_name, domain
        );

        // Template-based generation (LLM integration can be added later with async-trait crate)
        Ok(self.generate_template_landing_copy(app_name, domain, features, tone))
    }

    /// Generate landing copy using templates
    fn generate_template_landing_copy(
        &self,
        app_name: &str,
        domain: &str,
        features: &[String],
        tone: LandingCopyTone,
    ) -> LandingCopy {
        let (hero_headline, hero_subheadline) = match (domain, tone) {
            ("fitness", LandingCopyTone::Inspirational) => (
                format!("Reach Your Peak with {}", app_name),
                "Track workouts, visualize progress, and crush your goals. Your digital personal trainer, no excuses.",
            ),
            ("fitness", _) => (
                format!("Achieve Your Fitness Goals with {}", app_name),
                "Smart workout tracking, progress charts, and personalized goals. Train smarter, not harder.",
            ),
            ("ecommerce", LandingCopyTone::Urgent) => (
                format!("Shop {} - Limited Time Offers!", app_name),
                "Discover products you love at prices that surprise. Fast shipping, easy returns.",
            ),
            ("ecommerce", _) => (
                format!("Welcome to {}", app_name),
                "Your favorite products, just a click away. Dynamic catalog, smart cart, seamless checkout.",
            ),
            ("saas", LandingCopyTone::Professional) => (
                format!("{} - Data That Decides", app_name),
                "Real-time dashboard for founders and teams who need clarity, not spreadsheets.",
            ),
            ("saas", _) => (
                format!("{} - Work Smarter", app_name),
                "Centralize your metrics, automate reports, and get full visibility in real-time.",
            ),
            ("messaging", LandingCopyTone::Casual) => (
                format!("{} - Your Team, Connected", app_name),
                "Real-time messaging with channels, DMs, and powerful search. No lag, no limits.",
            ),
            _ => (
                format!("Welcome to {}", app_name),
                "Built with ByeBut — local-first, privacy-by-design, carbon-negative.",
            ),
        };

        let cta_primary = match domain {
            "fitness" => "Start Free Trial".to_string(),
            "ecommerce" => "Shop Now".to_string(),
            "saas" => "Start 14-Day Free Trial".to_string(),
            "messaging" => "Create Workspace".to_string(),
            _ => "Get Started".to_string(),
        };

        let cta_secondary = match domain {
            "fitness" => Some("View Demo".to_string()),
            "ecommerce" => Some("Today's Deals".to_string()),
            "saas" => Some("See Features".to_string()),
            "messaging" => Some("Take Tour".to_string()),
            _ => None,
        };

        let features_copy: Vec<FeatureCopy> = features
            .iter()
            .take(4)
            .map(|f| FeatureCopy {
                title: f.clone(),
                description: format!("Advanced {} capabilities for seamless experience.", f),
            })
            .collect();

        let testimonial_quote = match domain {
            "fitness" => "My clients are progressing 40% faster since using this app. The dashboard is incredible.",
            "ecommerce" => "Increased conversions by 60% in the first month. The one-step checkout makes all the difference.",
            "saas" => "From idea to functional app in 30 minutes. ByeBut Unicorn Agent is literally magic.",
            _ => "The best solution I've found. Highly recommended for anyone looking to improve.",
        }
        .to_string();

        let cta_section_headline = match domain {
            "fitness" => "Start Your Transformation Today".to_string(),
            "ecommerce" => "Ready to Shop More?".to_string(),
            "saas" => format!("Try {} Risk-Free", app_name),
            "messaging" => "Connect Your Team".to_string(),
            _ => format!("Try {} Today", app_name),
        };

        let cta_section_subtext = match domain {
            "fitness" => "Free forever. No credit card required.".to_string(),
            "ecommerce" => "First 30 days commission-free.".to_string(),
            "saas" => "14 days free. Cancel anytime.".to_string(),
            "messaging" => "Free for teams up to 10 users.".to_string(),
            _ => "Join thousands of satisfied users.".to_string(),
        };

        LandingCopy {
            hero_headline,
            hero_subheadline: hero_subheadline.to_string(),
            cta_primary,
            cta_secondary,
            features_copy,
            testimonial_quote,
            cta_section_headline,
            cta_section_subtext,
            generated_with_llm: false,
        }
    }
}

impl Default for ContentGenerationEngine {
    fn default() -> Self {
        Self::new(Arc::new(LegalComplianceEngine::new()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_detect_trend() {
        let legal = Arc::new(LegalComplianceEngine::new());
        let engine = ContentGenerationEngine::new(legal);

        let trend = engine
            .detect_trend(Platform::TikTok, "DigitalWellbeing".to_string())
            .unwrap();

        assert_eq!(trend.platform, Platform::TikTok);
        assert!(!trend.hashtag.is_empty());
    }

    #[test]
    fn test_generate_content_idea() {
        let legal = Arc::new(LegalComplianceEngine::new());
        let engine = ContentGenerationEngine::new(legal);

        // This is a blocking test, but we're testing the synchronous part
        // In real implementation, we'd need async test runner
        let result = engine.generate_template_content(
            &Platform::LinkedIn,
            "Productivity",
            &TargetAudience::Enterprises,
            &ContentTone::Professional,
            &engine
                .platform_characteristics
                .read()
                .unwrap_or_else(|e| e.into_inner())[&Platform::LinkedIn],
        );

        assert!(result.is_ok());
        let content = result.unwrap();
        assert!(!content.is_empty());
    }

    #[test]
    fn test_check_compliance() {
        let legal = Arc::new(LegalComplianceEngine::new());
        let engine = ContentGenerationEngine::new(legal);

        let result = engine
            .check_compliance(
                "ByeBut helps families with digital wellbeing",
                &Platform::LinkedIn,
                &TargetAudience::Parents,
            )
            .unwrap();

        assert!(result.is_compliant);
    }
}
