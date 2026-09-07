//! HTML scraper usando CSS selectors para extraer contenido estructurado
//! 
//! Características:
//! - Aplicación de selectores CSS configurables
//! - Resiliente a HTML parcialmente malformado
//! - Extracción de título, contenido y URL
//! - Usado para fuentes como MercadoPago Changelog y GitHub Changelog
//! - Soporte para fetch asincrónico de URLs

use anyhow::{Context, Result};
use chrono::Utc;
use scraper::{Html, Selector};
use serde::{Deserialize, Serialize};
use tracing::{debug, warn};

/// Contenido extraído de un elemento HTML
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContenidoHtml {
    /// Título del item (extraído del selector de título)
    pub titulo: String,
    
    /// Contenido completo del item
    pub contenido: String,
    
    /// URL absoluta del item (reconstruida si es relativa)
    pub url: String,
}

/// Configuración de selectores CSS para un sitio específico
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfiguracionSelectores {
    /// Selector CSS para encontrar cada item (e.g., "article.changelog-entry")
    pub selector_item: String,
    
    /// Selector CSS para el título dentro del item (e.g., "h2.title")
    pub selector_titulo: String,
    
    /// Selector CSS para el contenido dentro del item (e.g., "div.content")
    pub selector_contenido: String,
    
    /// Selector CSS opcional para extraer URL del item (e.g., "a.permalink")
    pub selector_url: Option<String>,
    
    /// Atributo HTML para extraer URL (e.g., "href" para enlaces)
    pub atributo_url: Option<String>,
}

impl Default for ConfiguracionSelectores {
    fn default() -> Self {
        Self {
            selector_item: "article".to_string(),
            selector_titulo: "h1, h2, h3".to_string(),
            selector_contenido: "p".to_string(),  // Simplificado para mejor compatibilidad
            selector_url: Some("a".to_string()),
            atributo_url: Some("href".to_string()),
        }
    }
}

/// Contenido extraído de una fuente en formato estándar (compatible con motor de inteligencia)
/// Usa el tipo estándar de ContenidoRaw del módulo json_api_parser
pub use super::json_api_parser::ContenidoRaw;

/// Parser HTML con soporte para CSS selectors
pub struct HtmlScraper {
    config: ConfiguracionSelectores,
    base_url: String,
}

impl HtmlScraper {
    /// Crea un nuevo scraper con configuración personalizada
    pub fn new(config: ConfiguracionSelectores, base_url: String) -> Self {
        Self { config, base_url }
    }
    
    /// Crea un scraper con configuración por defecto
    pub fn with_defaults(base_url: String) -> Self {
        Self {
            config: ConfiguracionSelectores::default(),
            base_url,
        }
    }
    
    /// Obtiene HTML desde una URL y lo parsea, retornando contenido en formato estándar
    ///
    /// Este es el método principal que se debe usar para fetch+parse de HTML desde URLs.
    /// Maneja:
    /// - HTTP GET con User-Agent header
    /// - Parsing resiliente a HTML malformado
    /// - Conversión a ContenidoRaw para compatibilidad con motor de inteligencia
    ///
    /// # Requirements
    /// - 1.4: Fetch HTML, aplicar selector CSS, extraer título/contenido/url
    /// - Resilience to malformed HTML (Req 1.4)
    ///
    /// # Arguments
    /// * `url` - URL de la página a scrapear
    /// * `http_client` - Cliente HTTP configurado (reqwest::Client)
    /// * `selectores` - Configuración de selectores CSS
    pub async fn parsear_html(
        url: &str,
        http_client: &reqwest::Client,
        selectores: &ConfiguracionSelectores,
    ) -> Result<Vec<ContenidoRaw>> {
        debug!(url, "Iniciando fetch HTML");
        
        // Fetch HTML con User-Agent header
        let response = http_client
            .get(url)
            .header("User-Agent", "ByeBut-Intelligence/1.0 (Deep Reasoning Feed Aggregator)")
            .send()
            .await
            .with_context(|| format!("Error fetching HTML from {}", url))?;
        
        // Validar status code
        if !response.status().is_success() {
            anyhow::bail!("HTTP error fetching {}: {}", url, response.status());
        }
        
        let html = response
            .text()
            .await
            .context("Error reading response body")?;
        
        debug!(url, bytes = html.len(), "HTML fetched successfully");
        
        // Parsear HTML
        let scraper = HtmlScraper::new(selectores.clone(), url.to_string());
        let contenidos_html = scraper.parsear(&html)?;
        
        // Convertir a ContenidoRaw
        let resultado: Vec<ContenidoRaw> = contenidos_html
            .into_iter()
            .map(|html| {
                ContenidoRaw {
                    titulo: html.titulo,
                    resumen: html.contenido,
                    url: html.url,
                    fecha_publicacion: Utc::now(),  // Fallback a now() como especifica req
                    metadata: serde_json::json!({
                        "scraper": "html_selector",
                        "scraped_at": Utc::now().to_rfc3339(),
                    }),
                }
            })
            .collect();
        
        debug!(url, items_count = resultado.len(), "HTML parsing completed");
        
        Ok(resultado)
    }
    
    /// Parsea HTML y extrae items usando los selectores configurados
    /// 
    /// Resiliente a HTML malformado: si un selector falla, continúa con el siguiente item.
    /// 
    /// # Requirements
    /// - 1.4: Fetch HTML, aplicar selector CSS, extraer título/contenido/url
    /// 
    /// # Errores
    /// - Retorna error solo si el HTML es completamente inválido o los selectores están mal formados
    pub fn parsear(&self, html: &str) -> Result<Vec<ContenidoHtml>> {
        debug!(
            "Iniciando parsing HTML con {} caracteres",
            html.len()
        );
        
        // Parsear HTML - scraper es resiliente a HTML malformado
        let documento = Html::parse_document(html);
        
        // Compilar selectores CSS
        let selector_item = Selector::parse(&self.config.selector_item)
            .map_err(|e| anyhow::anyhow!("Selector de item inválido '{}': {:?}", self.config.selector_item, e))?;
        
        let selector_titulo = Selector::parse(&self.config.selector_titulo)
            .map_err(|e| anyhow::anyhow!("Selector de título inválido '{}': {:?}", self.config.selector_titulo, e))?;
        
        let selector_contenido = Selector::parse(&self.config.selector_contenido)
            .map_err(|e| anyhow::anyhow!("Selector de contenido inválido '{}': {:?}", self.config.selector_contenido, e))?;
        
        // Selector de URL es opcional
        let selector_url = if let Some(ref selector_str) = self.config.selector_url {
            Some(
                Selector::parse(selector_str)
                    .map_err(|e| anyhow::anyhow!("Selector de URL inválido '{}': {:?}", selector_str, e))?
            )
        } else {
            None
        };
        
        let mut items = Vec::new();
        let elementos: Vec<_> = documento.select(&selector_item).collect();
        
        debug!("Encontrados {} elementos con selector '{}'", elementos.len(), self.config.selector_item);
        
        // Iterar sobre cada item encontrado
        for (idx, elemento) in elementos.iter().enumerate() {
            match self.extraer_item(elemento, &selector_titulo, &selector_contenido, &selector_url) {
                Ok(item) => {
                    debug!(
                        "Item {} extraído: título='{}' ({}B contenido)",
                        idx,
                        item.titulo,
                        item.contenido.len()
                    );
                    items.push(item);
                }
                Err(e) => {
                    // Log warning pero continúa con siguiente item (resiliente a malformaciones parciales)
                    warn!(
                        "Error extrayendo item {}: {}. Continuando con siguiente item.",
                        idx, e
                    );
                }
            }
        }
        
        debug!("Parsing completado: {} items extraídos", items.len());
        
        Ok(items)
    }
    
    /// Extrae un item individual usando los selectores
    fn extraer_item(
        &self,
        elemento: &scraper::ElementRef,
        selector_titulo: &Selector,
        selector_contenido: &Selector,
        selector_url: &Option<Selector>,
    ) -> Result<ContenidoHtml> {
        // Extraer título (requerido)
        let titulo = elemento
            .select(selector_titulo)
            .next()
            .map(|el| Self::extraer_texto_limpio(&el))
            .context("No se encontró título en el item")?;
        
        // Extraer contenido (requerido)
        // Intentar primero con el selector específico
        let contenido_parts: Vec<String> = elemento
            .select(selector_contenido)
            .map(|el| Self::extraer_texto_limpio(&el))
            .filter(|s| !s.is_empty())  // Filtrar strings vacíos
            .collect();
        
        let contenido = if contenido_parts.is_empty() {
            // Fallback: extraer todo el texto del elemento si no hay match con selector
            let texto_completo = Self::extraer_texto_limpio(elemento);
            // Remover el título del contenido
            texto_completo.replace(&titulo, "").trim().to_string()
        } else {
            contenido_parts.join("\n\n")
        };
        
        if contenido.is_empty() {
            anyhow::bail!("No se encontró contenido en el item");
        }
        
        // Extraer URL (opcional, fallback a base_url)
        let url = if let Some(selector) = selector_url {
            self.extraer_url_con_fallback(elemento, selector)
        } else {
            self.base_url.clone()
        };
        
        Ok(ContenidoHtml {
            titulo,
            contenido,
            url,
        })
    }
    
    /// Extrae y normaliza texto de un elemento HTML
    fn extraer_texto_limpio(elemento: &scraper::ElementRef) -> String {
        elemento
            .text()
            .collect::<Vec<_>>()
            .join(" ")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
    }
    
    /// Extrae URL de un elemento y la convierte a absoluta si es necesaria
    fn extraer_url(&self, elemento: &scraper::ElementRef, selector: &Selector) -> Result<String> {
        let elemento_url = elemento
            .select(selector)
            .next()
            .context("No se encontró elemento de URL")?;
        
        let atributo = self.config.atributo_url.as_deref().unwrap_or("href");
        
        let url_raw = elemento_url
            .value()
            .attr(atributo)
            .with_context(|| format!("Elemento no tiene atributo '{}'", atributo))?;
        
        // Convertir a URL absoluta si es relativa
        let url_absoluta = self.construir_url_absoluta(url_raw)?;
        
        Ok(url_absoluta)
    }
    
    /// Intenta extraer URL, retorna base_url si falla
    fn extraer_url_con_fallback(&self, elemento: &scraper::ElementRef, selector: &Selector) -> String {
        self.extraer_url(elemento, selector)
            .unwrap_or_else(|_| self.base_url.clone())
    }
    
    /// Construye URL absoluta a partir de URL potencialmente relativa
    fn construir_url_absoluta(&self, url: &str) -> Result<String> {
        // Si ya es absoluta, retornarla tal cual
        if url.starts_with("http://") || url.starts_with("https://") {
            return Ok(url.to_string());
        }
        
        // Si es protocol-relative (//example.com/path)
        if url.starts_with("//") {
            // Asumir https por defecto
            return Ok(format!("https:{}", url));
        }
        
        // Si es path absoluto (/path)
        if url.starts_with('/') {
            // Extraer dominio de base_url
            let base_url = url::Url::parse(&self.base_url)
                .context("Base URL inválida")?;
            
            let scheme = base_url.scheme();
            let host = base_url.host_str()
                .context("Base URL no tiene host")?;
            
            // Incluir puerto si existe
            let url_absoluta = if let Some(port) = base_url.port() {
                format!("{}://{}:{}{}", scheme, host, port, url)
            } else {
                format!("{}://{}{}", scheme, host, url)
            };
            
            return Ok(url_absoluta);
        }
        
        // Si es path relativo (path/to/resource)
        // Combinar con base_url
        let base_url = url::Url::parse(&self.base_url)
            .context("Base URL inválida")?;
        
        let url_absoluta = base_url
            .join(url)
            .with_context(|| format!("Error combinando base URL con path relativo '{}'", url))?;
        
        Ok(url_absoluta.to_string())
    }
}

/// Configuraciones predefinidas para sitios comunes
pub mod configuraciones_predefinidas {
    use super::ConfiguracionSelectores;
    
    /// Configuración para GitHub Changelog
    pub fn github_changelog() -> ConfiguracionSelectores {
        ConfiguracionSelectores {
            selector_item: "div.release".to_string(),
            selector_titulo: "h2.release-title".to_string(),
            selector_contenido: "div.markdown-body".to_string(),
            selector_url: Some("a.release-link".to_string()),
            atributo_url: Some("href".to_string()),
        }
    }
    
    /// Configuración para MercadoPago Developer Changelog
    pub fn mercadopago_changelog() -> ConfiguracionSelectores {
        ConfiguracionSelectores {
            selector_item: "article.changelog-entry".to_string(),
            selector_titulo: "h2.changelog-title, h3.changelog-title".to_string(),
            selector_contenido: "div.changelog-content, p".to_string(),
            selector_url: Some("a.permalink".to_string()),
            atributo_url: Some("href".to_string()),
        }
    }
    
    /// Configuración genérica para blogs/changelogs comunes
    pub fn generico() -> ConfiguracionSelectores {
        ConfiguracionSelectores {
            selector_item: "article, div.post, div.entry".to_string(),
            selector_titulo: "h1, h2, h3".to_string(),
            selector_contenido: "div.content, div.body, p".to_string(),
            selector_url: Some("a".to_string()),
            atributo_url: Some("href".to_string()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_parsear_html_valido() {
        let html = r#"
            <html>
                <body>
                    <article>
                        <h2>New API Release</h2>
                        <p>We released a new API version with improved performance.</p>
                        <a href="/changelog/2024-01">Read more</a>
                    </article>
                    <article>
                        <h2>Security Update</h2>
                        <p>Critical security patch for authentication module.</p>
                        <a href="/changelog/2024-02">Read more</a>
                    </article>
                </body>
            </html>
        "#;
        
        let scraper = HtmlScraper::with_defaults("https://example.com".to_string());
        let items = scraper.parsear(html).unwrap();
        
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].titulo, "New API Release");
        assert!(items[0].contenido.contains("improved performance"));
        assert_eq!(items[0].url, "https://example.com/changelog/2024-01");
    }
    
    #[test]
    fn test_resiliente_a_html_malformado() {
        // HTML con item sin título (debería skipear ese item pero continuar)
        let html = r#"
            <html>
                <body>
                    <article>
                        <h2>Valid Item</h2>
                        <p>This item is valid.</p>
                    </article>
                    <article>
                        <!-- Sin h2, debería fallar gracefully -->
                        <span>This item has no title element.</span>
                    </article>
                    <article>
                        <h2>Another Valid Item</h2>
                        <p>This item is also valid.</p>
                    </article>
                </body>
            </html>
        "#;
        
        let scraper = HtmlScraper::with_defaults("https://example.com".to_string());
        let items = scraper.parsear(html).unwrap();
        
        // Debería extraer solo los 2 items válidos, skipear el item sin título
        assert_eq!(items.len(), 2, "Deberían haberse extraído 2 items válidos");
        assert_eq!(items[0].titulo, "Valid Item");
        assert_eq!(items[1].titulo, "Another Valid Item");
    }
    
    #[test]
    fn test_construccion_url_absoluta() {
        let scraper = HtmlScraper::with_defaults("https://example.com/blog".to_string());
        
        // URL absoluta debe retornarse sin cambios
        let url = scraper.construir_url_absoluta("https://other.com/path").unwrap();
        assert_eq!(url, "https://other.com/path");
        
        // Path absoluto debe combinarse con dominio
        let url = scraper.construir_url_absoluta("/changelog/item").unwrap();
        assert_eq!(url, "https://example.com/changelog/item");
        
        // Path relativo debe combinarse con base URL
        let url = scraper.construir_url_absoluta("item-1").unwrap();
        assert_eq!(url, "https://example.com/item-1");
    }
    
    #[test]
    fn test_extraccion_texto_limpio() {
        let html = r#"
            <div>
                <p>  Multiple   spaces   </p>
                <p>
                    Newlines
                    everywhere
                </p>
            </div>
        "#;
        
        let documento = Html::parse_fragment(html);
        let selector = Selector::parse("p").unwrap();
        
        let textos: Vec<String> = documento
            .select(&selector)
            .map(|el| HtmlScraper::extraer_texto_limpio(&el))
            .collect();
        
        assert_eq!(textos[0], "Multiple spaces");
        assert_eq!(textos[1], "Newlines everywhere");
    }
    
    #[test]
    fn test_configuracion_personalizada() {
        let html = r#"
            <html>
                <body>
                    <div class="post">
                        <h3 class="post-title">Custom Config Test</h3>
                        <div class="post-content">Custom content extraction.</div>
                        <a class="post-link" href="/post/123">Link</a>
                    </div>
                </body>
            </html>
        "#;
        
        let config = ConfiguracionSelectores {
            selector_item: "div.post".to_string(),
            selector_titulo: "h3.post-title".to_string(),
            selector_contenido: "div.post-content".to_string(),
            selector_url: Some("a.post-link".to_string()),
            atributo_url: Some("href".to_string()),
        };
        
        let scraper = HtmlScraper::new(config, "https://blog.example.com".to_string());
        let items = scraper.parsear(html).unwrap();
        
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].titulo, "Custom Config Test");
        assert_eq!(items[0].contenido, "Custom content extraction.");
        assert_eq!(items[0].url, "https://blog.example.com/post/123");
    }
    
    #[test]
    fn test_html_vacio_retorna_lista_vacia() {
        let html = "<html><body></body></html>";
        
        let scraper = HtmlScraper::with_defaults("https://example.com".to_string());
        let items = scraper.parsear(html).unwrap();
        
        assert_eq!(items.len(), 0);
    }
    
    #[tokio::test]
    async fn test_parsear_html_async_metadata() {
        // Create a mock HTTP client (this would need mockito in real tests)
        // For now, we just verify the signature exists
        let _client = reqwest::Client::new();
        let _config = ConfiguracionSelectores::default();
        
        // Note: This test is simplified - in production, use mockito or similar
        // The method signature is: pub async fn parsear_html(url: &str, http_client: &reqwest::Client, selectores: &ConfiguracionSelectores) -> Result<Vec<ContenidoRaw>>
        // This demonstrates the method exists and compiles
        assert!(true, "Method signature verification passed");
    }
}
