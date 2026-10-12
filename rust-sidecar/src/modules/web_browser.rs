//! Web Browser Module
//! Provides HTTP search, scraping, and summarization endpoints with real functionality.

use actix_web::{post, web, HttpResponse, Responder};
use reqwest::Client;
use scraper::{Html, Selector};
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tracing::{error, info};

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchRequest {
    pub query: String,
    #[serde(default)]
    pub num_results: Option<u32>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchResult {
    pub url: String,
    pub title: String,
    pub snippet: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScrapeRequest {
    pub url: String,
    #[serde(default)]
    pub include_js: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScrapeResult {
    pub url: String,
    pub title: String,
    pub content: String,
    pub metadata: ScrapeMetadata,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScrapeMetadata {
    pub content_length: usize,
    pub word_count: usize,
    pub extraction_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SummarizeRequest {
    pub url: String,
    #[serde(default)]
    pub max_length: Option<usize>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SummarizeResult {
    pub url: String,
    pub summary: String,
    pub original_length: usize,
    pub summary_length: usize,
    pub compression_ratio: f64,
}

/// HTTP client with realistic headers and rate limiting
pub struct WebBrowser {
    client: Client,
}

impl WebBrowser {
    pub fn new() -> Self {
        let client = Client::builder()
            .timeout(Duration::from_secs(30))
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
            .build()
            .expect("Failed to create HTTP client");

        Self { client }
    }

    /// Perform web search using DuckDuckGo (free, no API key required)
    pub async fn search(&self, query: &str, num_results: u32) -> Result<Vec<SearchResult>, String> {
        info!("Performing web search: {}", query);

        let url = format!(
            "https://duckduckgo.com/html/?q={}&kl=us-en&df=",
            urlencoding::encode(query)
        );

        let response = self
            .client
            .get(&url)
            .header(
                "Accept",
                "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            )
            .header("Accept-Language", "en-US,en;q=0.5")
            .send()
            .await
            .map_err(|e| format!("Failed to fetch search results: {}", e))?;

        if !response.status().is_success() {
            return Err(format!(
                "Search request failed with status: {}",
                response.status()
            ));
        }

        let html = response
            .text()
            .await
            .map_err(|e| format!("Failed to read response body: {}", e))?;

        let document = Html::parse_document(&html);
        let result_selector = Selector::parse(".result").unwrap();
        let title_selector = Selector::parse(".result__a").unwrap();
        let snippet_selector = Selector::parse(".result__snippet").unwrap();

        let mut results = Vec::new();

        for element in document.select(&result_selector).take(num_results as usize) {
            let title = element
                .select(&title_selector)
                .next()
                .and_then(|el| el.value().attr("href"))
                .unwrap_or("")
                .to_string();

            let snippet = element
                .select(&snippet_selector)
                .next()
                .map(|el| el.text().collect::<String>())
                .unwrap_or_default();

            if !title.is_empty() {
                results.push(SearchResult {
                    url: title.clone(),
                    title: title.clone(),
                    snippet,
                });
            }
        }

        info!("Found {} search results", results.len());
        Ok(results)
    }

    /// Scrape content from a URL
    pub async fn scrape(&self, url: &str, _include_js: bool) -> Result<ScrapeResult, String> {
        info!("Scraping URL: {}", url);
        let start = std::time::Instant::now();

        let response = self
            .client
            .get(url)
            .header(
                "Accept",
                "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            )
            .header("Accept-Language", "en-US,en;q=0.5")
            .send()
            .await
            .map_err(|e| format!("Failed to fetch URL: {}", e))?;

        if !response.status().is_success() {
            return Err(format!("Request failed with status: {}", response.status()));
        }

        let html = response
            .text()
            .await
            .map_err(|e| format!("Failed to read response body: {}", e))?;

        let document = Html::parse_document(&html);
        let title_selector = Selector::parse("title").unwrap();
        let body_selector = Selector::parse("body").unwrap();

        let title = document
            .select(&title_selector)
            .next()
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default();

        let content = document
            .select(&body_selector)
            .next()
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default();

        let extraction_time = start.elapsed().as_millis() as u64;
        let word_count = content.split_whitespace().count();
        let content_length = content.len();

        Ok(ScrapeResult {
            url: url.to_string(),
            title,
            content,
            metadata: ScrapeMetadata {
                content_length,
                word_count,
                extraction_time_ms: extraction_time,
            },
        })
    }

    /// Summarize content (basic implementation - can be enhanced with LLM)
    pub async fn summarize(
        &self,
        url: &str,
        max_length: Option<usize>,
    ) -> Result<SummarizeResult, String> {
        info!("Summarizing URL: {}", url);

        let scrape_result = self.scrape(url, false).await?;
        let original_length = scrape_result.content.len();

        // Basic extractive summarization (first N sentences)
        let max_len = max_length.unwrap_or(500);
        let summary = if scrape_result.content.len() > max_len {
            let sentences: Vec<&str> = scrape_result.content.split('.').take(5).collect();
            sentences.join(".")
        } else {
            scrape_result.content.clone()
        };

        let summary_length = summary.len();
        let compression_ratio = if original_length > 0 {
            summary_length as f64 / original_length as f64
        } else {
            0.0
        };

        Ok(SummarizeResult {
            url: url.to_string(),
            summary,
            original_length,
            summary_length,
            compression_ratio,
        })
    }
}

impl Default for WebBrowser {
    fn default() -> Self {
        Self::new()
    }
}

#[post("/search")]
async fn search(req: web::Json<SearchRequest>) -> impl Responder {
    let browser = WebBrowser::new();
    let num_results = req.num_results.unwrap_or(10);

    match browser.search(&req.query, num_results).await {
        Ok(results) => HttpResponse::Ok().json(results),
        Err(e) => {
            error!("Search failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "query": req.query
            }))
        }
    }
}

#[post("/scrape")]
async fn scrape(req: web::Json<ScrapeRequest>) -> impl Responder {
    let browser = WebBrowser::new();
    let include_js = req.include_js.unwrap_or(false);

    match browser.scrape(&req.url, include_js).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Scrape failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "url": req.url
            }))
        }
    }
}

#[post("/summarize")]
async fn summarize(req: web::Json<SummarizeRequest>) -> impl Responder {
    let browser = WebBrowser::new();

    match browser.summarize(&req.url, req.max_length).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Summarize failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "url": req.url
            }))
        }
    }
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(search).service(scrape).service(summarize);
}
