//! Marketing Integration Module
//!
//! Expone los conectores de `rust_shared_modules::marketing` como API real
//! en rust-autonomous-sidecar (`/api/v1/marketing/*`).
//!
//! Credenciales por variables de entorno (todas opcionales — si falta la
//! config de una plataforma, el endpoint responde 503 `not_configured`,
//! NUNCA se simula una publicación):
//!
//! - X (Twitter): `X_ACCESS_TOKEN` (+ opcionales `X_CONSUMER_KEY`,
//!   `X_CONSUMER_SECRET`, `X_ACCESS_TOKEN_SECRET`; también acepta prefijo
//!   `TWITTER_` como fallback)
//! - LinkedIn: `LINKEDIN_ACCESS_TOKEN` + `LINKEDIN_USER_ID`
//!   (Person URN `urn:li:person:...` o id numérico) + opcional
//!   `LINKEDIN_ORGANIZATION_ID`
//! - Instagram: `INSTAGRAM_ACCESS_TOKEN` + `INSTAGRAM_BUSINESS_ACCOUNT_ID`
//! - YouTube: `YOUTUBE_ACCESS_TOKEN` + `YOUTUBE_CHANNEL_ID`
//! - Email: `EMAIL_API_KEY` (o `RESEND_API_KEY` / `POSTMARK_API_KEY`),
//!   `EMAIL_PROVIDER` = `resend`|`postmark` (default: resend si hay
//!   `RESEND_API_KEY`, postmark si hay `POSTMARK_API_KEY`),
//!   `EMAIL_FROM`, `EMAIL_FROM_NAME` (opcionales, con defaults)
//!
//! Fact-check gate: cada `publish` corre `factcheck_gate::pre_publish_check`
//! ANTES de llamar al connector. Si devuelve `Blocked`, el endpoint responde
//! 422. El connector vuelve a chequear internamente (doble verificación
//! intencional: protege también callers que no pasen por la API).

use rust_shared_modules::marketing::email_connector::EmailProvider;
use rust_shared_modules::marketing::platform_connector::{
    PlatformConnector, PlatformContent, PublishResult,
};
use rust_shared_modules::marketing::{
    EmailConnector, EmailConnectorConfig, InstagramConnector, InstagramConnectorConfig,
    LinkedInConnector, LinkedInConnectorConfig, XConnector, XConnectorConfig,
    YouTubeConnector, YouTubeConnectorConfig,
};
use std::sync::Arc;

/// Error de publicación con variante distinguible para mapear a HTTP.
#[derive(Debug)]
pub enum MarketingError {
    /// La plataforma no existe / nombre desconocido.
    UnknownPlatform(String),
    /// La plataforma existe pero no tiene credenciales configuradas.
    NotConfigured { platform: String, missing_env: &'static str },
    /// El fact-check gate bloqueó la publicación (claims contradichos).
    FactCheckBlocked(String),
    /// El connector falló (API del proveedor, rate limit, etc.).
    Connector(String),
}

impl std::fmt::Display for MarketingError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            MarketingError::UnknownPlatform(p) => write!(f, "unknown platform: {}", p),
            MarketingError::NotConfigured { platform, missing_env } => write!(
                f,
                "platform '{}' is not configured (missing env: {})",
                platform, missing_env
            ),
            MarketingError::FactCheckBlocked(r) => write!(f, "factcheck_blocked: {}", r),
            MarketingError::Connector(e) => write!(f, "{}", e),
        }
    }
}

/// Estado de una plataforma para `GET /platforms`.
#[derive(Debug, Clone, serde::Serialize)]
pub struct PlatformStatus {
    pub platform: &'static str,
    pub name: &'static str,
    pub configured: bool,
    /// Env vars requeridas (documentación para el operador).
    pub required_env: &'static [&'static str],
}

struct PlatformEntry {
    platform: &'static str,
    name: &'static str,
    required_env: &'static [&'static str],
    connector: Option<Arc<dyn PlatformConnector>>,
}

pub struct MarketingIntegration {
    platforms: Vec<PlatformEntry>,
}

fn env_any(names: &[&str]) -> Option<String> {
    names
        .iter()
        .find_map(|n| std::env::var(n).ok().filter(|v| !v.trim().is_empty()))
}

impl MarketingIntegration {
    /// Construye los connectors a partir de las env vars presentes.
    /// Las plataformas sin credenciales quedan `configured: false`.
    pub fn from_env() -> Self {
        let mut platforms = Vec::new();

        // ── X (Twitter) ──────────────────────────────────────────────
        // Solo `access_token` se usa realmente en publish (bearer auth).
        let x_token = env_any(&[
            "X_ACCESS_TOKEN",
            "TWITTER_ACCESS_TOKEN",
            "X_API_KEY",
        ]);
        let x_connector = x_token.map(|token| {
            let config = XConnectorConfig {
                consumer_key: env_any(&["X_CONSUMER_KEY", "TWITTER_CONSUMER_KEY"])
                    .unwrap_or_default(),
                consumer_secret: env_any(&["X_CONSUMER_SECRET", "TWITTER_CONSUMER_SECRET"])
                    .unwrap_or_default(),
                access_token: token,
                access_token_secret: env_any(&[
                    "X_ACCESS_TOKEN_SECRET",
                    "TWITTER_ACCESS_TOKEN_SECRET",
                ])
                .unwrap_or_default(),
            };
            Arc::new(XConnector::new(config)) as Arc<dyn PlatformConnector>
        });
        platforms.push(PlatformEntry {
            platform: "x",
            name: "X (Twitter)",
            required_env: &[
                "X_ACCESS_TOKEN",
                "X_CONSUMER_KEY",
                "X_CONSUMER_SECRET",
                "X_ACCESS_TOKEN_SECRET",
            ],
            connector: x_connector,
        });

        // ── LinkedIn ─────────────────────────────────────────────────
        let li_token = env_any(&["LINKEDIN_ACCESS_TOKEN"]);
        let li_user = env_any(&["LINKEDIN_USER_ID", "LINKEDIN_PERSON_URN"]);
        let li_connector = match (li_token, li_user) {
            (Some(access_token), Some(user_id)) => {
                let organization_id = env_any(&["LINKEDIN_ORGANIZATION_ID"]);
                Some(Arc::new(LinkedInConnector::new(LinkedInConnectorConfig {
                    access_token,
                    user_id,
                    organization_id,
                })) as Arc<dyn PlatformConnector>)
            }
            _ => None,
        };
        platforms.push(PlatformEntry {
            platform: "linkedin",
            name: "LinkedIn",
            required_env: &[
                "LINKEDIN_ACCESS_TOKEN",
                "LINKEDIN_USER_ID",
                "LINKEDIN_ORGANIZATION_ID (opcional)",
            ],
            connector: li_connector,
        });

        // ── Instagram ────────────────────────────────────────────────
        let ig_token = env_any(&["INSTAGRAM_ACCESS_TOKEN"]);
        let ig_account = env_any(&["INSTAGRAM_BUSINESS_ACCOUNT_ID"]);
        let ig_connector = match (ig_token, ig_account) {
            (Some(access_token), Some(business_account_id)) => {
                Some(Arc::new(InstagramConnector::new(
                    InstagramConnectorConfig {
                        access_token,
                        business_account_id,
                    },
                )) as Arc<dyn PlatformConnector>)
            }
            _ => None,
        };
        platforms.push(PlatformEntry {
            platform: "instagram",
            name: "Instagram",
            required_env: &[
                "INSTAGRAM_ACCESS_TOKEN",
                "INSTAGRAM_BUSINESS_ACCOUNT_ID",
            ],
            connector: ig_connector,
        });

        // ── YouTube ──────────────────────────────────────────────────
        let yt_token = env_any(&["YOUTUBE_ACCESS_TOKEN"]);
        let yt_channel = env_any(&["YOUTUBE_CHANNEL_ID"]);
        let yt_connector = match (yt_token, yt_channel) {
            (Some(access_token), Some(channel_id)) => {
                Some(Arc::new(YouTubeConnector::new(YouTubeConnectorConfig {
                    access_token,
                    channel_id,
                })) as Arc<dyn PlatformConnector>)
            }
            _ => None,
        };
        platforms.push(PlatformEntry {
            platform: "youtube",
            name: "YouTube",
            required_env: &["YOUTUBE_ACCESS_TOKEN", "YOUTUBE_CHANNEL_ID"],
            connector: yt_connector,
        });

        // ── Email (Resend / Postmark) ────────────────────────────────
        let email_provider = env_any(&[
            "RESEND_API_KEY",
            "POSTMARK_API_KEY",
            "EMAIL_API_KEY",
        ])
        .map(|_| {
            match env_any(&["EMAIL_PROVIDER"]).as_deref() {
                Some("postmark") => EmailProvider::Postmark,
                Some("resend") => EmailProvider::Resend,
                _ => {
                    if env_any(&["POSTMARK_API_KEY"]).is_some()
                        && env_any(&["RESEND_API_KEY"]).is_none()
                    {
                        EmailProvider::Postmark
                    } else {
                        EmailProvider::Resend
                    }
                }
            }
        });
        let email_key = env_any(&["EMAIL_API_KEY", "RESEND_API_KEY", "POSTMARK_API_KEY"]);
        let email_connector = match (email_key, email_provider) {
            (Some(api_key), Some(provider)) => {
                Some(Arc::new(EmailConnector::new(EmailConnectorConfig {
                    api_key,
                    provider,
                    from_email: env_any(&["EMAIL_FROM"])
                        .unwrap_or_else(|| "noreply@byebut.com".to_string()),
                    from_name: env_any(&["EMAIL_FROM_NAME"])
                        .unwrap_or_else(|| "ByeBut".to_string()),
                })) as Arc<dyn PlatformConnector>)
            }
            _ => None,
        };
        platforms.push(PlatformEntry {
            platform: "email",
            name: "Email",
            required_env: &[
                "EMAIL_API_KEY (o RESEND_API_KEY / POSTMARK_API_KEY)",
                "EMAIL_PROVIDER (opcional: resend|postmark)",
                "EMAIL_FROM (opcional)",
                "EMAIL_FROM_NAME (opcional)",
            ],
            connector: email_connector,
        });

        Self { platforms }
    }

    /// Estado de todas las plataformas (configurado sí/no + envs requeridas).
    pub fn platform_status(&self) -> Vec<PlatformStatus> {
        self.platforms
            .iter()
            .map(|p| PlatformStatus {
                platform: p.platform,
                name: p.name,
                configured: p.connector.is_some(),
                required_env: p.required_env,
            })
            .collect()
    }

    /// Normaliza alias de plataforma → clave canónica.
    pub fn normalize_platform(raw: &str) -> String {
        match raw.trim().to_lowercase().as_str() {
            "twitter" | "x.com" | "x" => "x".to_string(),
            other => other.to_string(),
        }
    }

    /// Publica contenido en una plataforma.
    ///
    /// 1. Resuelve el connector (404-style `UnknownPlatform` / 503-style
    ///    `NotConfigured`).
    /// 2. Corre `factcheck_gate::pre_publish_check` ANTES de publicar;
    ///    `Blocked` → `FactCheckBlocked` (el handler lo mapea a 422).
    /// 3. Delega en `connector.publish` (que re-chequea el gate
    ///    internamente — protección extra para callers no-API).
    pub async fn publish(
        &self,
        platform: &str,
        content: PlatformContent,
    ) -> Result<PublishResult, MarketingError> {
        let canonical = Self::normalize_platform(platform);
        let entry = self
            .platforms
            .iter()
            .find(|p| p.platform == canonical)
            .ok_or_else(|| MarketingError::UnknownPlatform(canonical.clone()))?;

        let connector = entry.connector.as_ref().ok_or_else(|| {
            MarketingError::NotConfigured {
                platform: entry.platform.to_string(),
                missing_env: entry.required_env[0],
            }
        })?;

        // Gate de fact-check ANTES de publicar (spec del endpoint).
        if let rust_shared_modules::marketing::factcheck_gate::GateResult::Blocked(reason) =
            rust_shared_modules::marketing::factcheck_gate::pre_publish_check(&content.text)
                .await
        {
            return Err(MarketingError::FactCheckBlocked(reason));
        }

        connector
            .publish(content)
            .await
            .map_err(|e| {
                // Si el connector bloqueó por factcheck (doble gate interno),
                // lo clasificamos igual para que el handler devuelva 422.
                if e.starts_with("factcheck_blocked:") {
                    MarketingError::FactCheckBlocked(e)
                } else {
                    MarketingError::Connector(e)
                }
            })
    }

    /// Métricas de un post ya publicado (si la plataforma las soporta).
    pub async fn metrics(
        &self,
        platform: &str,
        post_id: String,
    ) -> Result<rust_shared_modules::marketing::platform_connector::PlatformMetrics, MarketingError>
    {
        let canonical = Self::normalize_platform(platform);
        let entry = self
            .platforms
            .iter()
            .find(|p| p.platform == canonical)
            .ok_or_else(|| MarketingError::UnknownPlatform(canonical.clone()))?;
        let connector = entry.connector.as_ref().ok_or_else(|| {
            MarketingError::NotConfigured {
                platform: entry.platform.to_string(),
                missing_env: entry.required_env[0],
            }
        })?;
        connector
            .get_metrics(post_id)
            .await
            .map_err(MarketingError::Connector)
    }
}
