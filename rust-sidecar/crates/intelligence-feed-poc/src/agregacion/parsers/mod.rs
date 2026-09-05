//! Parsers para diferentes tipos de feeds

pub mod rss_parser;
pub mod html_scraper;
pub mod json_api_parser;

// Standard ContenidoRaw from json_api_parser
pub use json_api_parser::ContenidoRaw;

pub use rss_parser::RssParser;
pub use html_scraper::{HtmlScraper, ContenidoHtml, ConfiguracionSelectores, ContenidoRaw as ContenidoRawHtml};
pub use json_api_parser::JsonApiParser;
