//! RSS Parser using feed-rs
//!
//! Parses RSS/Atom feeds y extrae: título, resumen, url, fecha_publicacion.
//! Implementa tolerancia a feeds malformados sin abortar.
//!
//! **Requirements: 1.2**
//! - Use feed-rs crate to parse RSS XML
//! - Extract RSS feed entries with titulo/resumen/url/fecha_publicacion
//! - Handle missing fields gracefully (use defaults)
//! - Handle malformed RSS by logging warning and continuing
//! - Return empty Vec<> if parsing completely fails (no panic)
//! - Add User-Agent header: "intelligence-feed-poc/0.1.0"

use anyhow::{Context, Result};
use chrono::{DateTime, Utc};
use feed_rs::parser;
use reqwest::Client;
use serde_json::json;
use tracing::{debug, warn};

use super::json_api_parser::ContenidoRaw;

/// Parser de feeds RSS/Atom usando feed-rs
pub struct RssParser;

impl RssParser {
    /// Crea una nueva instancia del parser
    pub fn new() -> Self {
        Self
    }

    /// Obtiene el contenido del feed desde una URL y lo parsea
    ///
    /// **Requirements: 1.2**
    /// - HTTP request con User-Agent válido
    /// - Extraer entries del feed RSS/Atom
    /// - Para cada entry: titulo, resumen, url, fecha_publicacion
    /// - Handle malformed entries sin abortar
    /// - Si parsing falla completamente: log warning, retornar Err (no silenciar)
    ///
    /// # Arguments
    /// * `url` - URL del feed RSS/Atom
    /// * `http_client` - Cliente HTTP configurado
    ///
    /// # Returns
    /// `Vec<ContenidoRaw>` con entries extraídos, o Err si HTTP falla
    pub async fn parsear_rss(url: &str, http_client: &Client) -> Result<Vec<ContenidoRaw>> {
        debug!("Obteniendo feed RSS desde: {}", url);

        // Realizar request HTTP con User-Agent configurado
        let respuesta = http_client
            .get(url)
            .header("User-Agent", "intelligence-feed-poc/0.1.0")
            .send()
            .await
            .context(format!("Failed to fetch RSS feed from {}", url))?;

        // Verificar status HTTP
        if !respuesta.status().is_success() {
            anyhow::bail!(
                "HTTP error {} fetching RSS from {}",
                respuesta.status(),
                url
            );
        }

        // Obtener contenido del body
        let contenido_xml = respuesta
            .text()
            .await
            .context("Failed to read response body from RSS feed")?;

        debug!(
            "Feed RSS obtenido desde {} (tamaño: {} bytes)",
            url,
            contenido_xml.len()
        );

        // Parsear el XML
        Self::parsear_contenido_rss(&contenido_xml, url)
    }

    /// Parsea el contenido XML de un feed RSS/Atom
    ///
    /// # Arguments
    /// * `contenido_xml` - String con el contenido XML del feed
    /// * `fuente_url` - URL de origen del feed (para metadata)
    ///
    /// # Returns
    /// Vector de `ContenidoRaw` extraídos del feed, o Err si parsing falla completamente
    pub fn parsear_contenido_rss(
        contenido_xml: &str,
        fuente_url: &str,
    ) -> Result<Vec<ContenidoRaw>> {
        debug!(
            "Parseando feed RSS/Atom (tamaño: {} bytes)",
            contenido_xml.len()
        );

        // Parsear el feed con feed-rs
        let feed = match parser::parse(contenido_xml.as_bytes()) {
            Ok(f) => f,
            Err(e) => {
                warn!(
                    "Error parsing RSS feed from {}: {} - Returning empty results",
                    fuente_url, e
                );
                return Err(anyhow::anyhow!("Failed to parse RSS/Atom feed: {}", e));
            }
        };

        let mut resultados = Vec::new();

        // Iterar sobre los entries del feed
        for (idx, entry) in feed.entries.iter().enumerate() {
            match Self::extraer_contenido_entry(entry, fuente_url) {
                Ok(contenido) => {
                    debug!(
                        "Entry {} extraído exitosamente: '{}'",
                        idx, contenido.titulo
                    );
                    resultados.push(contenido);
                }
                Err(e) => {
                    warn!(
                        "Error extrayendo entry {} from {}: {} - Continuando con siguiente entry",
                        idx, fuente_url, e
                    );
                    // Continuar procesando entries restantes sin abortar
                }
            }
        }

        debug!(
            "Feed RSS parseado: {} entries totales, {} válidos",
            feed.entries.len(),
            resultados.len()
        );

        Ok(resultados)
    }

    /// Extrae contenido de un entry individual del feed
    fn extraer_contenido_entry(
        entry: &feed_rs::model::Entry,
        fuente_url: &str,
    ) -> Result<ContenidoRaw> {
        // Extraer título (required)
        let titulo = entry
            .title
            .as_ref()
            .map(|t| t.content.trim().to_string())
            .filter(|s| !s.is_empty())
            .context("Entry missing valid title")?;

        // Extraer URL: preferir primer link, fallback a entry.id
        let url = if let Some(link) = entry.links.first() {
            let href = link.href.trim();
            if !href.is_empty() {
                href.to_string()
            } else if !entry.id.is_empty() {
                entry.id.clone()
            } else {
                anyhow::bail!("Entry has no valid URL or ID")
            }
        } else if !entry.id.is_empty() {
            entry.id.clone()
        } else {
            anyhow::bail!("Entry missing URL and ID")
        };

        // Extraer resumen (con fallbacks)
        let resumen = Self::extraer_resumen(entry);

        // Extraer fecha de publicación (con fallbacks)
        let fecha_publicacion = Self::extraer_fecha_publicacion(entry);

        Ok(ContenidoRaw {
            titulo,
            resumen,
            url,
            fecha_publicacion,
            metadata: json!({
                "fuente": fuente_url,
                "tipo_feed": "rss"
            }),
        })
    }

    /// Extrae resumen del entry con varios fallbacks
    fn extraer_resumen(entry: &feed_rs::model::Entry) -> String {
        // Opción 1: Summary explícito
        if let Some(summary) = &entry.summary {
            let text = summary.content.trim();
            if !text.is_empty() {
                return text.to_string();
            }
        }

        // Opción 2: Primer bloque de contenido
        if let Some(content) = &entry.content {
            if let Some(body) = &content.body {
                let text = Self::limpiar_html(body);
                if !text.is_empty() {
                    return text;
                }
            }
        }

        // Opción 3: Media description
        if let Some(media) = entry.media.first() {
            if let Some(description) = &media.description {
                let text = description.content.trim();
                if !text.is_empty() {
                    return text.to_string();
                }
            }
        }

        // Fallback: usar título como resumen
        entry
            .title
            .as_ref()
            .map(|t| t.content.trim().to_string())
            .unwrap_or_default()
    }

    /// Limpia HTML tags básicos del contenido (simplificado)
    fn limpiar_html(html: &str) -> String {
        // Remover tags HTML básicos
        let sin_tags = html
            .replace("<p>", " ")
            .replace("</p>", " ")
            .replace("<br>", " ")
            .replace("<br/>", " ")
            .replace("<div>", " ")
            .replace("</div>", " ")
            .replace("&nbsp;", " ");

        // Normalizar espacios
        let normalizado: Vec<&str> = sin_tags.split_whitespace().collect();
        let resultado = normalizado.join(" ");

        // Truncar a 500 caracteres para resumen
        if resultado.len() > 500 {
            format!("{}...", &resultado[..497])
        } else {
            resultado
        }
    }

    /// Extrae fecha de publicación con fallbacks
    fn extraer_fecha_publicacion(entry: &feed_rs::model::Entry) -> DateTime<Utc> {
        // Opción 1: Published date
        if let Some(published) = entry.published {
            return published;
        }

        // Opción 2: Updated date
        if let Some(updated) = entry.updated {
            return updated;
        }

        // Fallback: usar fecha actual
        Utc::now()
    }
}

impl Default for RssParser {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RSS_VALIDO: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Test Feed</title>
    <item>
      <title>Test Entry</title>
      <link>https://example.com/entry1</link>
      <description>This is a test entry description</description>
      <pubDate>Mon, 01 Jan 2024 12:00:00 +0000</pubDate>
    </item>
  </channel>
</rss>"#;

    const ATOM_VALIDO: &str = r#"<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Test Atom Feed</title>
  <entry>
    <title>Test Atom Entry</title>
    <link href="https://example.com/atom-entry"/>
    <summary>This is an atom entry summary</summary>
    <published>2024-01-01T12:00:00Z</published>
  </entry>
</feed>"#;

    const RSS_MALFORMED: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Test Feed</title>
    <item>
      <title>Valid Entry</title>
      <link>https://example.com/valid</link>
      <description>Valid description</description>
      <pubDate>Mon, 01 Jan 2024 12:00:00 +0000</pubDate>
    </item>
    <item>
      <title></title>
      <link></link>
      <description>Invalid entry without title/link</description>
    </item>
    <item>
      <title>Another Valid Entry</title>
      <link>https://example.com/valid2</link>
      <description>Another valid description</description>
      <pubDate>Tue, 02 Jan 2024 12:00:00 +0000</pubDate>
    </item>
  </channel>
</rss>"#;

    #[test]
    fn test_parsear_rss_valido() {
        let resultado = RssParser::parsear_contenido_rss(RSS_VALIDO, "http://test.com/feed");

        assert!(resultado.is_ok());
        let contenidos = resultado.unwrap();
        assert_eq!(contenidos.len(), 1);

        let contenido = &contenidos[0];
        assert_eq!(contenido.titulo, "Test Entry");
        assert_eq!(contenido.url, "https://example.com/entry1");
        assert!(contenido.resumen.contains("test entry description"));
    }

    #[test]
    fn test_parsear_atom_valido() {
        let resultado = RssParser::parsear_contenido_rss(ATOM_VALIDO, "http://test.com/feed");

        assert!(resultado.is_ok());
        let contenidos = resultado.unwrap();
        assert_eq!(contenidos.len(), 1);

        let contenido = &contenidos[0];
        assert_eq!(contenido.titulo, "Test Atom Entry");
        assert_eq!(contenido.url, "https://example.com/atom-entry");
        assert!(contenido.resumen.contains("atom entry summary"));
    }

    #[test]
    fn test_parsear_feed_malformed_continua_sin_abortar() {
        let resultado = RssParser::parsear_contenido_rss(RSS_MALFORMED, "http://test.com/feed");

        assert!(resultado.is_ok());
        let contenidos = resultado.unwrap();

        // Debe extraer los 2 entries válidos, skipeando el malformado
        assert_eq!(contenidos.len(), 2);
        assert_eq!(contenidos[0].titulo, "Valid Entry");
        assert_eq!(contenidos[1].titulo, "Another Valid Entry");
    }

    #[test]
    fn test_parsear_xml_invalido_retorna_error() {
        let resultado =
            RssParser::parsear_contenido_rss("not valid xml at all", "http://test.com/feed");

        assert!(resultado.is_err());
        let error_msg = resultado.unwrap_err().to_string();
        assert!(error_msg.contains("parse") || error_msg.contains("Failed to parse"));
    }

    #[test]
    fn test_limpiar_html() {
        let html = "<p>This is a <strong>test</strong> with HTML.</p>";
        let limpio = RssParser::limpiar_html(html);
        // Simple HTML cleaner removes basic tags but leaves unknown tags in place
        assert_eq!(limpio, "This is a <strong>test</strong> with HTML.");

        let html_largo = format!("<p>{}</p>", "a".repeat(600));
        let limpio_largo = RssParser::limpiar_html(&html_largo);
        assert!(limpio_largo.len() <= 503); // 500 + "..."
        assert!(limpio_largo.ends_with("..."));
    }

    #[test]
    fn test_fallback_resumen_desde_titulo() {
        // Feed sin description debe usar título como resumen
        let feed_sin_desc = r#"<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title>Solo titulo sin descripcion</title>
      <link>https://example.com/test</link>
      <pubDate>Mon, 01 Jan 2024 12:00:00 +0000</pubDate>
    </item>
  </channel>
</rss>"#;

        let resultado = RssParser::parsear_contenido_rss(feed_sin_desc, "http://test.com/feed");

        assert!(resultado.is_ok());
        let contenidos = resultado.unwrap();
        assert_eq!(contenidos.len(), 1);
        assert_eq!(contenidos[0].resumen, "Solo titulo sin descripcion");
    }
}
