//! Parsers para diferentes tipos de feeds

pub mod html_scraper;
pub mod json_api_parser;
pub mod rss_parser;

// Standard ContenidoRaw from json_api_parser
pub use json_api_parser::ContenidoRaw;

pub use html_scraper::{
    ConfiguracionSelectores, ContenidoHtml, ContenidoRaw as ContenidoRawHtml, HtmlScraper,
};
pub use json_api_parser::JsonApiParser;
pub use rss_parser::RssParser;
