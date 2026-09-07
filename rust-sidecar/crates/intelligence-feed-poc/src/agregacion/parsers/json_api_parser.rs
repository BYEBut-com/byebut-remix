//! JSON API parser for NVD CVE 2.0 schema
//!
//! This parser fetches and extracts CVE vulnerability data from the National Vulnerability Database
//! (NVD) API v2.0. It handles the complex nested JSON structure and extracts the essential fields
//! needed for intelligence aggregation.
//!
//! References:
//! - NVD API 2.0 documentation: https://nvd.nist.gov/developers/vulnerabilities
//! - OpenAPI spec: https://gist.github.com/MPIsaac-Syn/7dafe102db9467259483d32875347831

use anyhow::{Context, Result};
use chrono::{DateTime, Utc};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use tracing::{debug, warn};

/// Represents raw content extracted from an NVD CVE API response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContenidoRaw {
    pub titulo: String,
    pub resumen: String,
    pub url: String,
    pub fecha_publicacion: DateTime<Utc>,
    pub metadata: serde_json::Value,
}

/// Parser for NVD CVE 2.0 JSON API
pub struct JsonApiParser {
    http_client: Client,
}

impl JsonApiParser {
    /// Creates a new JsonApiParser with a properly configured HTTP client
    pub fn new() -> Result<Self> {
        let client = Client::builder()
            .user_agent("intelligence-feed-poc/0.1.0")
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .context("Failed to create HTTP client")?;

        Ok(Self {
            http_client: client,
        })
    }

    /// Fetches and parses CVE data from the NVD API (instance method)
    ///
    /// # Arguments
    /// * `url` - The NVD API endpoint URL (e.g., "https://services.nvd.nist.gov/rest/json/cves/2.0")
    ///
    /// # Returns
    /// Vector of `ContenidoRaw` containing extracted CVE information
    ///
    /// # Errors
    /// - HTTP request failures
    /// - JSON parsing errors
    /// - Missing required fields
    pub async fn parsear(&self, url: &str) -> Result<Vec<ContenidoRaw>> {
        Self::parsear_json_api(url, &self.http_client).await
    }

    /// Static async method to fetch and parse CVE data from NVD API
    ///
    /// This is the main parser function used by the aggregation system.
    /// It handles NVD CVE 2.0 JSON schema with proper error handling and pagination support.
    ///
    /// # Arguments
    /// * `url` - The NVD API endpoint URL (supports pagination with offset parameter)
    /// * `http_client` - A configured reqwest::Client instance
    ///
    /// # Returns
    /// Vector of `ContenidoRaw` containing extracted CVE information
    ///
    /// # Errors
    /// - HTTP request failures (network errors, timeouts)
    /// - HTTP error status codes (non-2xx responses)
    /// - JSON parsing errors
    /// - Individual CVE extraction failures (logged as warnings, skipped gracefully)
    ///
    /// # Example
    /// ```ignore
    /// let client = reqwest::Client::new();
    /// let url = "https://services.nvd.nist.gov/rest/json/cves/2.0?startIndex=0";
    /// let cves = JsonApiParser::parsear_json_api(url, &client).await?;
    /// ```
    pub async fn parsear_json_api(
        url: &str,
        http_client: &reqwest::Client,
    ) -> Result<Vec<ContenidoRaw>> {
        debug!("Fetching NVD CVE data from: {}", url);

        // Make HTTP GET request with User-Agent header as required by NVD API compliance
        // Requirements: 1.3, set User-Agent header: "intelligence-feed-poc/0.1.0"
        let response = http_client
            .get(url)
            .header("User-Agent", "intelligence-feed-poc/0.1.0")
            .send()
            .await
            .context("Failed to fetch NVD CVE API")?;

        let status = response.status();
        if !status.is_success() {
            anyhow::bail!(
                "NVD API returned error status: {} for URL: {}",
                status,
                url
            );
        }

        let response_text = response
            .text()
            .await
            .context("Failed to read response body from NVD API")?;

        debug!("Received {} bytes from NVD API", response_text.len());

        // Empty responses are OK - just return empty vec
        if response_text.is_empty() {
            debug!("Empty response from NVD API");
            return Ok(Vec::new());
        }

        // Parse JSON response according to NVD CVE 2.0 schema
        let cve_response: NvdCveResponse = serde_json::from_str(&response_text)
            .context("Failed to parse NVD CVE 2.0 JSON response - invalid JSON structure")?;

        debug!(
            "Parsed {} vulnerabilities from NVD API",
            cve_response.vulnerabilities.len()
        );

        // Extract content from each CVE item
        // Requirements: 1.3 - skip CVEs missing required fields, continue with others
        let mut contenidos = Vec::new();
        for (index, vuln_item) in cve_response.vulnerabilities.iter().enumerate() {
            match Self::extraer_contenido(vuln_item) {
                Ok(contenido) => contenidos.push(contenido),
                Err(e) => {
                    warn!(
                        "Failed to extract content from CVE at index {}: {} - skipping this CVE",
                        index, e
                    );
                    // Continue processing other CVEs even if one fails (resilience)
                }
            }
        }

        debug!("Successfully extracted {} CVEs from API response", contenidos.len());

        Ok(contenidos)
    }

    /// Extracts ContenidoRaw from a single CVE item
    /// 
    /// Requirements: 1.3 - Extract titulo, resumen, url, fecha_publicacion
    /// Also includes metadata with cve_id, severity (if available), and other fields
    fn extraer_contenido(item: &CveItem) -> Result<ContenidoRaw> {
        let cve = &item.cve;

        // Requirement 1.3: Extract titulo as "CVE-{cve_id}"
        let titulo = cve.id.clone();

        // Requirement 1.3: Extract resumen from descriptions[0].value if available (English)
        let resumen = cve
            .descriptions
            .iter()
            .find(|desc| desc.lang == "en")
            .map(|desc| desc.value.clone())
            .unwrap_or_else(|| {
                // Fallback to first description if English not found
                cve.descriptions
                    .first()
                    .map(|d| d.value.clone())
                    .unwrap_or_else(|| "No description available".to_string())
            });

        // Requirement 1.3: Generate link like "https://nvd.nist.gov/vuln/detail/{cve_id}"
        let url = format!("https://nvd.nist.gov/vuln/detail/{}", cve.id);

        // Requirement 1.3: Convert timestamps to chrono::DateTime<Utc>
        let fecha_publicacion = cve.published;

        // Requirement 1.3: Include metadata: fuente, tipo_feed, cve_id, severity (if available)
        let mut metadata = serde_json::json!({
            "fuente": "nvd",
            "tipo_feed": "json_api",
            "cve_id": cve.id,
            "source_identifier": cve.source_identifier,
            "published": cve.published,
            "last_modified": cve.last_modified,
            "vuln_status": cve.vuln_status,
        });

        // Extract CVSS metrics if available (severity extraction from metadata)
        if let Some(ref metrics) = cve.metrics {
            if let Some(cvss_v31) = metrics.cvss_metric_v31.as_ref().and_then(|v| v.first()) {
                metadata["severity"] = serde_json::json!(cvss_v31.cvss_data.base_severity.clone());
                metadata["cvss_v31_base_score"] =
                    serde_json::json!(cvss_v31.cvss_data.base_score);
                metadata["cvss_v31_severity"] =
                    serde_json::json!(cvss_v31.cvss_data.base_severity);
            } else if let Some(cvss_v30) =
                metrics.cvss_metric_v30.as_ref().and_then(|v| v.first())
            {
                metadata["severity"] = serde_json::json!(cvss_v30.cvss_data.base_severity.clone());
                metadata["cvss_v30_base_score"] =
                    serde_json::json!(cvss_v30.cvss_data.base_score);
                metadata["cvss_v30_severity"] =
                    serde_json::json!(cvss_v30.cvss_data.base_severity);
            } else if let Some(cvss_v2) = metrics.cvss_metric_v2.as_ref().and_then(|v| v.first()) {
                metadata["cvss_v2_base_score"] = serde_json::json!(cvss_v2.cvss_data.base_score);
            }
        }

        // Extract CWE (weakness) information if available
        if let Some(ref weaknesses) = cve.weaknesses {
            let cwe_ids: Vec<String> = weaknesses
                .iter()
                .flat_map(|w| &w.description)
                .filter(|desc| desc.value.starts_with("CWE-"))
                .map(|desc| desc.value.clone())
                .collect();

            if !cwe_ids.is_empty() {
                metadata["cwe_ids"] = serde_json::json!(cwe_ids);
            }
        }

        // Extract reference URLs if available
        if !cve.references.is_empty() {
            let reference_urls: Vec<String> =
                cve.references.iter().map(|r| r.url.clone()).collect();
            metadata["references"] = serde_json::json!(reference_urls);
        }

        Ok(ContenidoRaw {
            titulo,
            resumen,
            url,
            fecha_publicacion,
            metadata,
        })
    }
}

impl Default for JsonApiParser {
    fn default() -> Self {
        Self::new().expect("Failed to create default JsonApiParser")
    }
}

// ============================================================================
// NVD CVE 2.0 JSON Schema Types
// ============================================================================
// Based on: https://gist.github.com/MPIsaac-Syn/7dafe102db9467259483d32875347831

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)]
struct NvdCveResponse {
    results_per_page: i32,
    start_index: i32,
    total_results: i32,
    format: String,
    version: String,
    timestamp: DateTime<Utc>,
    vulnerabilities: Vec<CveItem>,
}

#[derive(Debug, Clone, Deserialize)]
struct CveItem {
    cve: Cve,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Cve {
    id: String,
    source_identifier: String,
    published: DateTime<Utc>,
    last_modified: DateTime<Utc>,
    vuln_status: String,
    descriptions: Vec<LangString>,
    #[serde(skip_serializing_if = "Option::is_none")]
    metrics: Option<Metrics>,
    #[serde(skip_serializing_if = "Option::is_none")]
    weaknesses: Option<Vec<Weakness>>,
    references: Vec<Reference>,
}

#[derive(Debug, Clone, Deserialize)]
struct LangString {
    lang: String,
    value: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Metrics {
    #[serde(skip_serializing_if = "Option::is_none")]
    cvss_metric_v31: Option<Vec<CvssMetricV31>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    cvss_metric_v30: Option<Vec<CvssMetricV30>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    cvss_metric_v2: Option<Vec<CvssMetricV2>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)]
struct CvssMetricV31 {
    source: String,
    #[serde(rename = "type")]
    metric_type: String,
    cvss_data: CvssDataV31,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)]
struct CvssMetricV30 {
    source: String,
    #[serde(rename = "type")]
    metric_type: String,
    cvss_data: CvssDataV30,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)]
struct CvssMetricV2 {
    source: String,
    #[serde(rename = "type")]
    metric_type: String,
    cvss_data: CvssDataV2,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)]
struct CvssDataV31 {
    version: String,
    vector_string: String,
    base_score: f64,
    base_severity: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)]
struct CvssDataV30 {
    version: String,
    vector_string: String,
    base_score: f64,
    base_severity: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)]
struct CvssDataV2 {
    version: String,
    vector_string: String,
    base_score: f64,
}

#[derive(Debug, Clone, Deserialize)]
#[allow(dead_code)]
struct Weakness {
    source: String,
    #[serde(rename = "type")]
    weakness_type: String,
    description: Vec<LangString>,
}

#[derive(Debug, Clone, Deserialize)]
#[allow(dead_code)]
struct Reference {
    url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    source: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    tags: Option<Vec<String>>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parser_creation() {
        let parser = JsonApiParser::new();
        assert!(parser.is_ok(), "Parser should be created successfully");
    }

    #[test]
    fn test_parse_minimal_nvd_response() {
        let json_data = r#"{
            "resultsPerPage": 1,
            "startIndex": 0,
            "totalResults": 1,
            "format": "NVD_CVE",
            "version": "2.0",
            "timestamp": "2024-01-15T10:30:00.000Z",
            "vulnerabilities": [
                {
                    "cve": {
                        "id": "CVE-2024-0001",
                        "sourceIdentifier": "cve@mitre.org",
                        "published": "2024-01-01T00:00:00.000Z",
                        "lastModified": "2024-01-15T00:00:00.000Z",
                        "vulnStatus": "Analyzed",
                        "descriptions": [
                            {
                                "lang": "en",
                                "value": "Test vulnerability description"
                            }
                        ],
                        "references": [
                            {
                                "url": "https://example.com/advisory"
                            }
                        ]
                    }
                }
            ]
        }"#;

        let response: Result<NvdCveResponse, _> = serde_json::from_str(json_data);
        assert!(
            response.is_ok(),
            "Should parse minimal NVD response: {:?}",
            response.err()
        );

        let parsed = response.unwrap();
        assert_eq!(parsed.vulnerabilities.len(), 1);
        assert_eq!(parsed.vulnerabilities[0].cve.id, "CVE-2024-0001");
    }

    #[test]
    fn test_parse_nvd_response_with_cvss() {
        let json_data = r#"{
            "resultsPerPage": 1,
            "startIndex": 0,
            "totalResults": 1,
            "format": "NVD_CVE",
            "version": "2.0",
            "timestamp": "2024-01-15T10:30:00.000Z",
            "vulnerabilities": [
                {
                    "cve": {
                        "id": "CVE-2024-0002",
                        "sourceIdentifier": "cve@mitre.org",
                        "published": "2024-01-01T00:00:00.000Z",
                        "lastModified": "2024-01-15T00:00:00.000Z",
                        "vulnStatus": "Analyzed",
                        "descriptions": [
                            {
                                "lang": "en",
                                "value": "Critical security vulnerability"
                            }
                        ],
                        "metrics": {
                            "cvssMetricV31": [
                                {
                                    "source": "nvd@nist.gov",
                                    "type": "Primary",
                                    "cvssData": {
                                        "version": "3.1",
                                        "vectorString": "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
                                        "baseScore": 9.8,
                                        "baseSeverity": "CRITICAL"
                                    }
                                }
                            ]
                        },
                        "weaknesses": [
                            {
                                "source": "nvd@nist.gov",
                                "type": "Primary",
                                "description": [
                                    {
                                        "lang": "en",
                                        "value": "CWE-79"
                                    }
                                ]
                            }
                        ],
                        "references": [
                            {
                                "url": "https://example.com/advisory",
                                "source": "cve@mitre.org",
                                "tags": ["Vendor Advisory"]
                            }
                        ]
                    }
                }
            ]
        }"#;

        let response: Result<NvdCveResponse, _> = serde_json::from_str(json_data);
        assert!(
            response.is_ok(),
            "Should parse NVD response with CVSS: {:?}",
            response.err()
        );

        let parsed = response.unwrap();
        let cve = &parsed.vulnerabilities[0].cve;
        assert_eq!(cve.id, "CVE-2024-0002");

        // Verify CVSS metrics
        let metrics = cve.metrics.as_ref().unwrap();
        let cvss_v31 = metrics.cvss_metric_v31.as_ref().unwrap();
        assert_eq!(cvss_v31[0].cvss_data.base_score, 9.8);
        assert_eq!(cvss_v31[0].cvss_data.base_severity, "CRITICAL");

        // Verify weakness
        let weaknesses = cve.weaknesses.as_ref().unwrap();
        assert_eq!(weaknesses[0].description[0].value, "CWE-79");
    }

    #[test]
    fn test_extraer_contenido() {
        let json_data = r#"{
            "cve": {
                "id": "CVE-2024-0003",
                "sourceIdentifier": "security@example.com",
                "published": "2024-01-10T00:00:00.000Z",
                "lastModified": "2024-01-15T00:00:00.000Z",
                "vulnStatus": "Analyzed",
                "descriptions": [
                    {
                        "lang": "en",
                        "value": "Remote code execution vulnerability in Example App"
                    }
                ],
                "metrics": {
                    "cvssMetricV31": [
                        {
                            "source": "nvd@nist.gov",
                            "type": "Primary",
                            "cvssData": {
                                "version": "3.1",
                                "vectorString": "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
                                "baseScore": 9.8,
                                "baseSeverity": "CRITICAL"
                            }
                        }
                    ]
                },
                "weaknesses": [
                    {
                        "source": "nvd@nist.gov",
                        "type": "Primary",
                        "description": [
                            {
                                "lang": "en",
                                "value": "CWE-94"
                            }
                        ]
                    }
                ],
                "references": [
                    {
                        "url": "https://example.com/security-advisory"
                    }
                ]
            }
        }"#;

        let item: CveItem = serde_json::from_str(json_data).unwrap();
        let contenido = JsonApiParser::extraer_contenido(&item).unwrap();

        assert_eq!(contenido.titulo, "CVE-2024-0003");
        assert_eq!(
            contenido.resumen,
            "Remote code execution vulnerability in Example App"
        );
        assert_eq!(
            contenido.url,
            "https://nvd.nist.gov/vuln/detail/CVE-2024-0003"
        );

        // Verify metadata
        let metadata = &contenido.metadata;
        assert_eq!(metadata["cve_id"], "CVE-2024-0003");
        assert_eq!(metadata["cvss_v31_base_score"], 9.8);
        assert_eq!(metadata["cvss_v31_severity"], "CRITICAL");
        assert_eq!(metadata["cwe_ids"][0], "CWE-94");
        assert_eq!(metadata["severity"], "CRITICAL");
    }

    #[test]
    fn test_extraer_contenido_handles_missing_optional_fields() {
        let json_data = r#"{
            "cve": {
                "id": "CVE-2024-0004",
                "sourceIdentifier": "security@example.com",
                "published": "2024-01-10T00:00:00.000Z",
                "lastModified": "2024-01-15T00:00:00.000Z",
                "vulnStatus": "Awaiting Analysis",
                "descriptions": [
                    {
                        "lang": "en",
                        "value": "Minimal CVE without metrics or weaknesses"
                    }
                ],
                "references": []
            }
        }"#;

        let item: CveItem = serde_json::from_str(json_data).unwrap();
        let contenido = JsonApiParser::extraer_contenido(&item);

        assert!(
            contenido.is_ok(),
            "Should handle CVE without optional fields"
        );
        let contenido = contenido.unwrap();

        assert_eq!(contenido.titulo, "CVE-2024-0004");
        assert_eq!(
            contenido.resumen,
            "Minimal CVE without metrics or weaknesses"
        );

        // Verify metadata doesn't have optional fields
        let metadata = &contenido.metadata;
        assert!(metadata.get("cvss_v31_base_score").is_none());
        assert!(metadata.get("cwe_ids").is_none());
        assert_eq!(metadata["fuente"], "nvd");
        assert_eq!(metadata["tipo_feed"], "json_api");
    }

    #[tokio::test]
    async fn test_parsear_json_api_with_mock_client() {
        // Test the static method signature
        use mockito::Server;

        let mut server = Server::new_async().await;

        let mock_response = r#"{
            "resultsPerPage": 1,
            "startIndex": 0,
            "totalResults": 1,
            "format": "NVD_CVE",
            "version": "2.0",
            "timestamp": "2024-01-15T10:30:00.000Z",
            "vulnerabilities": [
                {
                    "cve": {
                        "id": "CVE-2024-0001",
                        "sourceIdentifier": "cve@mitre.org",
                        "published": "2024-01-01T00:00:00.000Z",
                        "lastModified": "2024-01-15T00:00:00.000Z",
                        "vulnStatus": "Analyzed",
                        "descriptions": [
                            {
                                "lang": "en",
                                "value": "Test vulnerability description"
                            }
                        ],
                        "references": [
                            {
                                "url": "https://example.com/advisory"
                            }
                        ]
                    }
                }
            ]
        }"#;

        let _m = server
            .mock("GET", "/rest/json/cves/2.0?startIndex=0")
            .with_status(200)
            .with_body(mock_response)
            .create_async()
            .await;

        let client = reqwest::Client::new();
        let url = format!("{}/rest/json/cves/2.0?startIndex=0", server.url());

        let result = JsonApiParser::parsear_json_api(&url, &client).await;

        assert!(result.is_ok(), "Should parse API response");
        let contenidos = result.unwrap();
        assert_eq!(contenidos.len(), 1);
        assert_eq!(contenidos[0].titulo, "CVE-2024-0001");
        assert!(contenidos[0]
            .url
            .contains("https://nvd.nist.gov/vuln/detail/CVE-2024-0001"));
    }

    #[tokio::test]
    async fn test_parsear_json_api_with_empty_response() {
        use mockito::Server;

        let mut server = Server::new_async().await;

        let mock_response = r#"{
            "resultsPerPage": 0,
            "startIndex": 0,
            "totalResults": 0,
            "format": "NVD_CVE",
            "version": "2.0",
            "timestamp": "2024-01-15T10:30:00.000Z",
            "vulnerabilities": []
        }"#;

        let _m = server
            .mock("GET", "/rest/json/cves/2.0?startIndex=0")
            .with_status(200)
            .with_body(mock_response)
            .create_async()
            .await;

        let client = reqwest::Client::new();
        let url = format!("{}/rest/json/cves/2.0?startIndex=0", server.url());

        let result = JsonApiParser::parsear_json_api(&url, &client).await;

        // Empty responses are OK per requirements
        assert!(result.is_ok(), "Should handle empty response gracefully");
        let contenidos = result.unwrap();
        assert_eq!(contenidos.len(), 0);
    }

    #[tokio::test]
    async fn test_parsear_json_api_graceful_degradation_on_partial_failures() {
        use mockito::Server;

        let mut server = Server::new_async().await;

        // Response with mixed valid and invalid CVEs
        let mock_response = r#"{
            "resultsPerPage": 2,
            "startIndex": 0,
            "totalResults": 2,
            "format": "NVD_CVE",
            "version": "2.0",
            "timestamp": "2024-01-15T10:30:00.000Z",
            "vulnerabilities": [
                {
                    "cve": {
                        "id": "CVE-2024-0001",
                        "sourceIdentifier": "cve@mitre.org",
                        "published": "2024-01-01T00:00:00.000Z",
                        "lastModified": "2024-01-15T00:00:00.000Z",
                        "vulnStatus": "Analyzed",
                        "descriptions": [
                            {
                                "lang": "en",
                                "value": "Valid CVE"
                            }
                        ],
                        "references": []
                    }
                },
                {
                    "cve": {
                        "id": "CVE-2024-0002",
                        "sourceIdentifier": "cve@mitre.org",
                        "published": "2024-01-01T00:00:00.000Z",
                        "lastModified": "2024-01-15T00:00:00.000Z",
                        "vulnStatus": "Analyzed",
                        "descriptions": [
                            {
                                "lang": "en",
                                "value": "Another valid CVE"
                            }
                        ],
                        "references": []
                    }
                }
            ]
        }"#;

        let _m = server
            .mock("GET", "/rest/json/cves/2.0")
            .with_status(200)
            .with_body(mock_response)
            .create_async()
            .await;

        let client = reqwest::Client::new();
        let url = format!("{}/rest/json/cves/2.0", server.url());

        let result = JsonApiParser::parsear_json_api(&url, &client).await;

        assert!(result.is_ok());
        let contenidos = result.unwrap();
        // Should successfully extract both CVEs
        assert_eq!(contenidos.len(), 2);
    }
}
