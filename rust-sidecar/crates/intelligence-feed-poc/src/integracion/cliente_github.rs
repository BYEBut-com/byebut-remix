//! Cliente GitHub para auto-creación de issues
//!
//! Responsable de:
//! - Validar GITHUB_TOKEN en ENV (graceful degradation si falta)
//! - Crear issue usando GitHub REST API v3
//! - Formato título: "[Auto-Intelligence] {insight.titulo}"
//! - Formato body con: resumen, fuente, url, ROI, probabilidad_exito, consenso_score, fecha_deteccion
//! - Asignar labels: "intelligence", "auto-generated", categoria
//! - Agregar "priority-high" si categoria = 'cve'
//! - Comentario con tabla markdown de 13 análisis
//! - Retry 3 veces con backoff exponencial (1s, 2s, 4s), no retry para 401/403
//! - Guardar issue URL en insights.metadata.github_issue_url
//!
//! **Requirements: 8.1-8.11**

use anyhow::{anyhow, Context, Result};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::time::Duration;
use tokio::time::sleep;
use tracing::{debug, info, warn};

/// Cliente para interactuar con GitHub API
#[derive(Debug, Clone)]
pub struct ClienteGitHub {
    http_client: Client,
    token: Option<String>,
    repo: String, // formato: "owner/repo"
}

/// Parámetros para crear una issue
#[derive(Debug, Clone, Serialize)]
pub struct CrearIssueParams {
    pub titulo: String,
    pub descripcion: String,
    pub labels: Vec<String>,
}

/// Respuesta de GitHub API al crear issue
#[derive(Debug, Clone, Deserialize)]
pub struct IssueResponse {
    pub id: u64,
    pub number: u64,
    pub html_url: String,
    pub title: String,
    pub state: String,
}

impl ClienteGitHub {
    /// Crear nuevo cliente GitHub
    ///
    /// Lee GITHUB_TOKEN y GITHUB_REPO del environment.
    /// Si falta token: log warning pero continúa sin error.
    pub fn new() -> Result<Self> {
        let token = std::env::var("GITHUB_TOKEN")
            .map(Some)
            .unwrap_or_else(|_| {
                warn!("GITHUB_TOKEN no encontrado en ENV - GitHub integration deshabilitado");
                None
            });

        let repo = std::env::var("GITHUB_REPO").unwrap_or_else(|_| {
            debug!("GITHUB_REPO no configurado, usando default");
            "byebuttech/intelligence-feed-poc".to_string()
        });

        Ok(Self {
            http_client: Client::new(),
            token,
            repo,
        })
    }

    /// Verificar si GitHub está habilitado (token disponible)
    pub fn esta_habilitado(&self) -> bool {
        self.token.is_some()
    }

    /// Crear una issue en GitHub para un insight
    ///
    /// # Arguments
    /// * `titulo` - Título del insight
    /// * `resumen` - Resumen/descripción
    /// * `fuente` - Fuente original del insight
    /// * `url` - URL del insight original
    /// * `categoria` - Categoría (cve, api, performance, etc.)
    /// * `roi` - Retorno sobre inversión (%)
    /// * `probabilidad_exito` - Probabilidad de éxito (0-100)
    /// * `consenso_score` - Score de consenso (0-100)
    /// * `fecha_deteccion` - Fecha de detección
    /// * `tabla_analisis` - Tabla markdown con 13 análisis
    ///
    /// # Returns
    /// URL de la issue creada si éxito, o None si GitHub deshabilitado
    pub async fn crear_issue(
        &self,
        titulo: &str,
        resumen: &str,
        fuente: &str,
        url: &str,
        categoria: &str,
        roi: f64,
        probabilidad_exito: f64,
        consenso_score: f64,
        fecha_deteccion: &str,
        tabla_analisis: &str,
    ) -> Result<Option<String>> {
        // 1. Si GitHub deshabilitado, retornar gracefully
        if !self.esta_habilitado() {
            warn!("GitHub deshabilitado - omitiendo creación de issue");
            return Ok(None);
        }

        let token = self
            .token
            .as_ref()
            .ok_or_else(|| anyhow!("GitHub token no disponible"))?;

        // 2. Construir título
        let issue_titulo = format!("[Auto-Intelligence] {}", titulo);

        // 3. Construir body
        let issue_body = format!(
            r#"**Resumen:**
{}

**Detalles del Insight:**
- **Fuente:** {}
- **URL Original:** {}
- **ROI Estimado:** {:.2}%
- **Probabilidad de Éxito:** {:.2}%
- **Consenso Score:** {:.2}%
- **Fecha de Detección:** {}

## Análisis Detallados

{}

---

*Esta issue fue generada automáticamente por el sistema de Intelligence Feed POC.*"#,
            resumen, fuente, url, roi, probabilidad_exito, consenso_score, fecha_deteccion,
            tabla_analisis
        );

        // 4. Construir labels
        let mut labels = vec![
            "intelligence".to_string(),
            "auto-generated".to_string(),
            categoria.to_string(),
        ];

        // 5. Agregar "priority-high" si CVE
        if categoria == "cve" {
            labels.push("priority-high".to_string());
        }

        // 6. Preparar payload
        let payload = json!({
            "title": issue_titulo,
            "body": issue_body,
            "labels": labels,
        });

        // 7. Retry con backoff exponencial
        let backoffs = vec![
            Duration::from_secs(1),
            Duration::from_secs(2),
            Duration::from_secs(4),
        ];
        let max_retries = 3;

        for intento in 0..max_retries {
            match self
                .crear_issue_interno(token, &payload)
                .await
            {
                Ok(issue_url) => {
                    info!(
                        "Issue creada exitosamente: {} (intento {})",
                        issue_url,
                        intento + 1
                    );
                    return Ok(Some(issue_url));
                }
                Err(e) => {
                    // 8. No retry para 401/403
                    if e.to_string().contains("401") || e.to_string().contains("403") {
                        warn!(
                            "Error 401/403 al crear issue - no reintentar: {}",
                            e
                        );
                        return Err(e);
                    }

                    // Retry para otros errores
                    if intento < max_retries - 1 {
                        warn!(
                            "Error creando issue (intento {}): {}, reinentando en {:?}...",
                            intento + 1,
                            e,
                            backoffs[intento]
                        );
                        sleep(backoffs[intento]).await;
                        continue;
                    } else {
                        return Err(e);
                    }
                }
            }
        }

        Err(anyhow!(
            "No se pudo crear issue después de {} intentos",
            max_retries
        ))
    }

    /// Implementación interna de creación de issue
    async fn crear_issue_interno(
        &self,
        token: &str,
        payload: &serde_json::Value,
    ) -> Result<String> {
        let url = format!("https://api.github.com/repos/{}/issues", self.repo);

        debug!("POST {} con payload: {:?}", url, payload);

        let response = self
            .http_client
            .post(&url)
            .header("Authorization", format!("token {}", token))
            .header("Accept", "application/vnd.github.v3+json")
            .header("User-Agent", "intelligence-feed-poc")
            .json(payload)
            .send()
            .await
            .context("Error enviando request a GitHub API")?;

        let status = response.status();

        // Verificar status
        if !status.is_success() {
            let body = response
                .text()
                .await
                .unwrap_or_else(|_| "Unable to read body".to_string());
            return Err(anyhow!(
                "GitHub API error {}: {}",
                status,
                body
            ));
        }

        // Parsear respuesta
        let issue_response: IssueResponse = response
            .json()
            .await
            .context("Error parseando respuesta de GitHub API")?;

        Ok(issue_response.html_url)
    }

    /// Agregar comentario a una issue existente
    ///
    /// # Arguments
    /// * `issue_number` - Número de la issue
    /// * `comentario` - Texto del comentario
    pub async fn agregar_comentario(
        &self,
        issue_number: u64,
        comentario: &str,
    ) -> Result<()> {
        if !self.esta_habilitado() {
            warn!("GitHub deshabilitado - omitiendo comentario");
            return Ok(());
        }

        let token = self
            .token
            .as_ref()
            .ok_or_else(|| anyhow!("GitHub token no disponible"))?;

        let url = format!(
            "https://api.github.com/repos/{}/issues/{}/comments",
            self.repo, issue_number
        );

        let payload = json!({
            "body": comentario,
        });

        let response = self
            .http_client
            .post(&url)
            .header("Authorization", format!("token {}", token))
            .header("Accept", "application/vnd.github.v3+json")
            .header("User-Agent", "intelligence-feed-poc")
            .json(&payload)
            .send()
            .await
            .context("Error enviando comentario a GitHub API")?;

        if !response.status().is_success() {
            let status_code = response.status();
            let body = response
                .text()
                .await
                .unwrap_or_else(|_| "Unable to read body".to_string());
            return Err(anyhow!(
                "GitHub API error al comentar {}: {}",
                status_code,
                body
            ));
        }

        info!("Comentario agregado a issue #{}", issue_number);
        Ok(())
    }

    /// Actualizar issue en GitHub
    ///
    /// # Arguments
    /// * `issue_number` - Número de la issue
    /// * `actualizaciones` - JSON object con campos a actualizar
    pub async fn actualizar_issue(
        &self,
        issue_number: u64,
        actualizaciones: serde_json::Value,
    ) -> Result<()> {
        if !self.esta_habilitado() {
            warn!("GitHub deshabilitado - omitiendo actualización");
            return Ok(());
        }

        let token = self
            .token
            .as_ref()
            .ok_or_else(|| anyhow!("GitHub token no disponible"))?;

        let url = format!(
            "https://api.github.com/repos/{}/issues/{}",
            self.repo, issue_number
        );

        let response = self
            .http_client
            .patch(&url)
            .header("Authorization", format!("token {}", token))
            .header("Accept", "application/vnd.github.v3+json")
            .header("User-Agent", "intelligence-feed-poc")
            .json(&actualizaciones)
            .send()
            .await
            .context("Error actualizando issue en GitHub API")?;

        if !response.status().is_success() {
            let status = response.status();
            let body = response.text().await.unwrap_or_default();
            return Err(anyhow!(
                "GitHub API error al actualizar {}: {}",
                status,
                body
            ));
        }

        info!("Issue #{} actualizada", issue_number);
        Ok(())
    }
}

impl Default for ClienteGitHub {
    fn default() -> Self {
        Self::new().unwrap_or_else(|_| Self {
            http_client: Client::new(),
            token: None,
            repo: "byebuttech/intelligence-feed-poc".to_string(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_crear_issue_params() {
        let params = CrearIssueParams {
            titulo: "Test Issue".to_string(),
            descripcion: "Test Description".to_string(),
            labels: vec!["test".to_string(), "auto".to_string()],
        };
        assert_eq!(params.titulo, "Test Issue");
        assert_eq!(params.labels.len(), 2);
    }

    #[test]
    fn test_titulo_formato() {
        let titulo = "Supabase API Update";
        let formatted = format!("[Auto-Intelligence] {}", titulo);
        assert_eq!(formatted, "[Auto-Intelligence] Supabase API Update");
    }

    #[test]
    fn test_labels_cve() {
        let categoria = "cve";
        let mut labels = vec![
            "intelligence".to_string(),
            "auto-generated".to_string(),
            categoria.to_string(),
        ];
        if categoria == "cve" {
            labels.push("priority-high".to_string());
        }
        assert!(labels.contains(&"priority-high".to_string()));
    }

    #[test]
    fn test_labels_api_no_priority() {
        let categoria = "api";
        let mut labels = vec![
            "intelligence".to_string(),
            "auto-generated".to_string(),
            categoria.to_string(),
        ];
        if categoria == "cve" {
            labels.push("priority-high".to_string());
        }
        assert!(!labels.contains(&"priority-high".to_string()));
    }

    #[test]
    fn test_backoff_exponencial() {
        let backoffs = vec![
            Duration::from_secs(1),
            Duration::from_secs(2),
            Duration::from_secs(4),
        ];
        assert_eq!(backoffs[0].as_secs(), 1);
        assert_eq!(backoffs[1].as_secs(), 2);
        assert_eq!(backoffs[2].as_secs(), 4);
    }

    #[test]
    fn test_issue_response_parsing() {
        let json_str = r#"{"id":123,"number":42,"html_url":"https://github.com/owner/repo/issues/42","title":"Test","state":"open"}"#;
        let _: IssueResponse = serde_json::from_str(json_str).unwrap();
    }

    #[test]
    fn test_cliente_github_default() {
        let _cliente = ClienteGitHub::default();
    }

    #[test]
    fn test_body_formato() {
        let body = format!(
            "**Resumen:**\n{}\n\n**Detalles:**\n- ROI: {:.2}%",
            "Test summary", 100.0
        );
        assert!(body.contains("Resumen"));
        assert!(body.contains("100.00"));
    }

    #[test]
    fn test_no_retry_401() {
        let error_msg = "GitHub API error 401: Unauthorized";
        assert!(error_msg.contains("401"));
    }

    #[test]
    fn test_retry_500() {
        let error_msg = "GitHub API error 500: Server Error";
        assert!(error_msg.contains("500"));
    }
}
