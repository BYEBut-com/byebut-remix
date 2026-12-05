use super::platform_connector::{
    PlatformAuth, PlatformConnector, PlatformContent, PlatformMetrics, PublishResult,
    RateLimitStatus,
};
use async_trait::async_trait;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::json;

#[derive(Debug, Clone)]
pub struct EmailConnectorConfig {
    pub api_key: String,
    pub provider: EmailProvider,
    pub from_email: String,
    pub from_name: String,
}

#[derive(Debug, Clone, PartialEq)]
pub enum EmailProvider {
    Resend,
    Postmark,
}

pub struct EmailConnector {
    config: EmailConnectorConfig,
    http_client: reqwest::Client,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmailTemplate {
    pub name: String,
    pub subject: String,
    pub html_body: String,
    pub text_body: String,
    pub list_unsubscribe_url: String,
}

impl EmailConnector {
    pub fn new(config: EmailConnectorConfig) -> Self {
        Self {
            config,
            http_client: reqwest::Client::new(),
        }
    }

    fn get_api_endpoint(&self) -> &'static str {
        match self.config.provider {
            EmailProvider::Resend => "https://api.resend.com/emails",
            EmailProvider::Postmark => "https://api.postmarkapp.com/email",
        }
    }

    fn build_email_payload(
        &self,
        to_email: &str,
        to_name: &str,
        template: &EmailTemplate,
        _unsubscribe_token: &str,
    ) -> serde_json::Value {
        match self.config.provider {
            EmailProvider::Resend => {
                json!({
                    "from": format!("{} <{}>", self.config.from_name, self.config.from_email),
                    "to": format!("{} <{}>", to_name, to_email),
                    "subject": &template.subject,
                    "html": &template.html_body,
                    "text": &template.text_body,
                    "headers": {
                        "List-Unsubscribe": format!("<{}>", template.list_unsubscribe_url),
                        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                    }
                })
            }
            EmailProvider::Postmark => {
                json!({
                    "From": format!("{} <{}>", self.config.from_name, self.config.from_email),
                    "To": to_email,
                    "ReplyTo": &self.config.from_email,
                    "Subject": &template.subject,
                    "HtmlBody": &template.html_body,
                    "TextBody": &template.text_body,
                    "Headers": [
                        {
                            "Name": "List-Unsubscribe",
                            "Value": format!("<{}>", template.list_unsubscribe_url),
                        },
                        {
                            "Name": "List-Unsubscribe-Post",
                            "Value": "List-Unsubscribe=One-Click",
                        }
                    ]
                })
            }
        }
    }

    fn create_referral_template(recipient_name: &str, referral_link: &str) -> EmailTemplate {
        let subject = "¡Referí ByeBut y ganá recompensas!".to_string();
        let html_body = format!(
            r#"<html>
<body style="font-family: sans-serif; color: #333;">
  <h2>Hola {}</h2>
  <p>Te invitamos a referir ByeBut y ganar recompensas increíbles.</p>
  <p><strong>Tu link de referido:</strong></p>
  <p><a href="{}" style="color: #0066cc; text-decoration: none; font-weight: bold;">{}</a></p>
  <p>Cada amigo que refiera obtendrás 100 $BYE tokens + 30 días de acceso premium.</p>
  <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">
  <p style="font-size: 12px; color: #999;">Si no deseás recibir más emails, podés <a href="{}" style="color: #0066cc;">cancelar tu suscripción aquí</a>.</p>
</body>
</html>"#,
            recipient_name, referral_link, referral_link, "{{UNSUBSCRIBE_URL}}"
        );

        let text_body = format!(
            "Hola {}\n\nTe invitamos a referir ByeBut y ganar recompensas.\n\nTu link: {}\n\nCada referido: 100 $BYE tokens + 30 días.",
            recipient_name, referral_link
        );

        EmailTemplate {
            name: "referral_invite".to_string(),
            subject,
            html_body,
            text_body,
            list_unsubscribe_url: "{{UNSUBSCRIBE_URL}}".to_string(),
        }
    }
}

#[async_trait]
impl PlatformConnector for EmailConnector {
    async fn authorize(&self, _oauth_code: String) -> Result<PlatformAuth, String> {
        Ok(PlatformAuth {
            access_token: self.config.api_key.clone(),
            refresh_token: None,
            expires_at: None, // API keys don't expire
            scope: "email.send,email.analytics".to_string(),
        })
    }

    async fn publish(&self, content: PlatformContent) -> Result<PublishResult, String> {
        if let super::factcheck_gate::GateResult::Blocked(reason) =
            super::factcheck_gate::pre_publish_check(&content.text).await
        {
            return Err(format!("factcheck_blocked: {}", reason));
        }

        let to_email = content
            .metadata
            .get("to_email")
            .and_then(|v| v.as_str())
            .ok_or("Missing to_email in metadata")?;

        let to_name = content
            .metadata
            .get("to_name")
            .and_then(|v| v.as_str())
            .unwrap_or("Valued Customer");

        let template_type = content
            .metadata
            .get("template_type")
            .and_then(|v| v.as_str())
            .unwrap_or("generic");

        let template = match template_type {
            "referral" => {
                let referral_link = content
                    .metadata
                    .get("referral_link")
                    .and_then(|v| v.as_str())
                    .ok_or("Missing referral_link for referral template")?;
                Self::create_referral_template(to_name, referral_link)
            }
            _ => EmailTemplate {
                name: "generic".to_string(),
                subject: content
                    .metadata
                    .get("subject")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Update from ByeBut")
                    .to_string(),
                html_body: format!("<html><body>{}</body></html>", content.text),
                text_body: content.text.clone(),
                list_unsubscribe_url: "{{UNSUBSCRIBE_URL}}".to_string(),
            },
        };

        let unsubscribe_token = uuid::Uuid::new_v4().to_string();
        let payload = self.build_email_payload(to_email, to_name, &template, &unsubscribe_token);

        match self
            .http_client
            .post(self.get_api_endpoint())
            .header("Authorization", format!("Bearer {}", self.config.api_key))
            .json(&payload)
            .send()
            .await
        {
            Ok(response) if response.status().is_success() => {
                let data: serde_json::Value = response
                    .json()
                    .await
                    .map_err(|e| format!("JSON parse error: {}", e))?;

                let email_id = match self.config.provider {
                    EmailProvider::Resend => {
                        data["id"].as_str().ok_or("Missing email ID")?.to_string()
                    }
                    EmailProvider::Postmark => data["MessageID"]
                        .as_str()
                        .ok_or("Missing MessageID")?
                        .to_string(),
                };

                Ok(PublishResult {
                    platform: "email".to_string(),
                    post_id: email_id,
                    url: format!("mailto:{}", to_email),
                    published_at: Utc::now(),
                })
            }
            Ok(response) => {
                let status = response.status();
                let body = response.text().await.unwrap_or_default();
                Err(format!("Email API error {}: {}", status, body))
            }
            Err(e) => Err(format!("HTTP error: {}", e)),
        }
    }

    async fn get_metrics(&self, post_id: String) -> Result<PlatformMetrics, String> {
        // Email metrics require webhooks in production
        // For POC, return placeholder
        Ok(PlatformMetrics {
            post_id,
            impressions: 1, // Sent = 1 impression
            clicks: 0,
            shares: 0,
            engagement_rate: 0.0,
            timestamp: Utc::now(),
        })
    }

    async fn rate_limit_status(&self) -> Result<RateLimitStatus, String> {
        // Email providers: 500-1000 emails/min for dedicated IPs
        Ok(RateLimitStatus {
            remaining_requests: 1000,
            reset_at: Utc::now() + chrono::Duration::minutes(1),
        })
    }

    fn platform_name(&self) -> &str {
        "Email"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_create_referral_template() {
        let template =
            EmailConnector::create_referral_template("Juan", "https://byebut.com/?ref=ABC");
        assert!(template.html_body.contains("Juan"));
        assert!(template.html_body.contains("https://byebut.com/?ref=ABC"));
        assert!(template.subject.contains("Referí"));
    }

    #[test]
    fn test_email_payload_resend() {
        let config = EmailConnectorConfig {
            api_key: "test".to_string(),
            provider: EmailProvider::Resend,
            from_email: "noreply@byebut.com".to_string(),
            from_name: "ByeBut".to_string(),
        };

        let connector = EmailConnector::new(config);
        let template = EmailTemplate {
            name: "test".to_string(),
            subject: "Test".to_string(),
            html_body: "<p>Test</p>".to_string(),
            text_body: "Test".to_string(),
            list_unsubscribe_url: "https://unsub.byebut.com".to_string(),
        };

        let payload =
            connector.build_email_payload("user@example.com", "User", &template, "token123");
        assert!(payload["from"].as_str().is_some());
        assert!(payload["to"].as_str().is_some());
    }

    #[test]
    fn test_email_payload_postmark() {
        let config = EmailConnectorConfig {
            api_key: "test".to_string(),
            provider: EmailProvider::Postmark,
            from_email: "noreply@byebut.com".to_string(),
            from_name: "ByeBut".to_string(),
        };

        let connector = EmailConnector::new(config);
        let template = EmailTemplate {
            name: "test".to_string(),
            subject: "Test".to_string(),
            html_body: "<p>Test</p>".to_string(),
            text_body: "Test".to_string(),
            list_unsubscribe_url: "https://unsub.byebut.com".to_string(),
        };

        let payload =
            connector.build_email_payload("user@example.com", "User", &template, "token123");
        assert!(payload["From"].as_str().is_some());
        assert!(payload["To"].as_str().is_some());
    }

    #[test]
    fn test_email_connector_provider_endpoints() {
        let resend_config = EmailConnectorConfig {
            api_key: "test".to_string(),
            provider: EmailProvider::Resend,
            from_email: "noreply@byebut.com".to_string(),
            from_name: "ByeBut".to_string(),
        };

        let resend_connector = EmailConnector::new(resend_config);
        assert_eq!(
            resend_connector.get_api_endpoint(),
            "https://api.resend.com/emails"
        );

        let postmark_config = EmailConnectorConfig {
            api_key: "test".to_string(),
            provider: EmailProvider::Postmark,
            from_email: "noreply@byebut.com".to_string(),
            from_name: "ByeBut".to_string(),
        };

        let postmark_connector = EmailConnector::new(postmark_config);
        assert_eq!(
            postmark_connector.get_api_endpoint(),
            "https://api.postmarkapp.com/email"
        );
    }
}
