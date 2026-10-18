use actix_web::{web, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[allow(deprecated)]
use crate::modules::hybrid_rag::{HybridRAG, HybridRAGConfig, RAGProcessingResult};
use crate::modules::iaea_knowledge_scraper::{
    IaeaKnowledgeScraper, IksConfig, NuclearDataSource,
};
#[allow(deprecated)]
use crate::modules::intelligence_engine::{LocalAiClassifier, LocalAiConfig};
use crate::modules::local_knowledge::{KnowledgeBaseConfig, LocalKnowledgeBase};

// === Types ===
#[derive(Debug, Serialize, Deserialize)]
pub struct RAGProcessRequest {
    pub query: String,
    pub user_id: String,
    #[serde(default)]
    pub force_llm: bool, // Forzar LLM incluso si local tiene alta confianza
    #[serde(default = "default_context_limit")]
    pub context_limit: usize, // Max chunks a recuperar
}

fn default_context_limit() -> usize {
    5
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RAGProcessResponse {
    pub result: RAGProcessingResult,
    pub processing_summary: ProcessingSummary,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ProcessingSummary {
    pub total_latency_ms: u64,
    pub local_ai_latency_us: u64,
    pub context_retrieval_us: u64,
    pub llm_call_us: u64,
    pub decision_logic_us: u64,
    pub cost_usd: f64,
    pub savings_usd: f64,
    pub processing_path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct IaeaScrapRequest {
    pub category: String, // "climate", "water", "agriculture", "safety", "security", etc.
}

#[derive(Debug, Serialize, Deserialize)]
pub struct IaeaScrapResponse {
    pub publications: Vec<IaeaPublication>,
    pub count: usize,
    pub category: String,
    pub extracted_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct IaeaPublication {
    pub publication_id: String,
    pub title: String,
    pub authors: Vec<String>,
    pub nuclear_category: String,
    pub isotopic_data: Option<IsotopicDataRef>,
    pub protocols: Vec<String>,
    pub confidence_score: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct IsotopicDataRef {
    pub elements: Vec<String>,
    pub measurement_methods: Vec<String>,
    pub data_quality_score: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct IaeaProtocolsRequest {
    pub category: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct IaeaProtocolsResponse {
    pub protocols: Vec<NuclearProtocol>,
    pub count: usize,
    pub category: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct NuclearProtocol {
    pub protocol_id: String,
    pub name: String,
    pub category: String,
    pub description: String,
    pub implementation_steps: Vec<String>,
    pub compliance_standards: Vec<String>,
    pub effectiveness_score: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct IaeaSyncRequest {
    pub source: String, // "ENDF", "NNDC", "INIS"
}

#[derive(Debug, Serialize, Deserialize)]
pub struct IaeaSyncResponse {
    pub sync_id: String,
    pub source: String,
    pub status: String,
    pub records_synced: u32,
    pub last_sync: DateTime<Utc>,
    pub next_sync: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LocalQueryRequest {
    pub query: String,
    #[serde(default = "default_top_k")]
    pub top_k: usize,
}

fn default_top_k() -> usize {
    10
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LocalQueryResponse {
    pub results: Vec<LocalSearchResult>,
    pub total_results: usize,
    pub query_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LocalSearchResult {
    pub chunk_id: String,
    pub content: String,
    pub similarity: f64,
    pub source_document: String,
    pub metadata: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct KnowledgeMetricsResponse {
    pub total_queries_processed: u64,
    pub total_cost_usd: f64,
    pub total_savings_usd: f64,
    pub avg_latency_ms: f64,
    pub accuracy_metrics: AccuracyMetrics,
    pub path_distribution: PathDistribution,
    pub cost_efficiency: CostEfficiency,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AccuracyMetrics {
    pub true_positives: u64,
    pub false_positives: u64,
    pub true_negatives: u64,
    pub false_negatives: u64,
    pub precision: f32,
    pub recall: f32,
    pub f1_score: f32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PathDistribution {
    pub local_only: u64,
    pub local_with_context: u64,
    pub local_with_llm: u64,
    pub hybrid_cascade: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CostEfficiency {
    pub avg_cost_per_request: f64,
    pub avg_savings_per_request: f64,
    pub cost_percentage_local: f32,
    pub cost_percentage_llm: f32,
    pub roi_multiplier: f32,
}

// === State ===
pub struct KnowledgeSynthesizerState {
    pub hybrid_rag: Arc<HybridRAG>,
    pub iaea_scraper: Arc<IaeaKnowledgeScraper>,
    pub local_kb: Arc<LocalKnowledgeBase>,
}

impl KnowledgeSynthesizerState {
    pub async fn new() -> Self {
        let kb_config = KnowledgeBaseConfig {
            db_path: std::path::PathBuf::from("data/knowledge/local_knowledge.db"),
            ..Default::default()
        };

        let local_kb = match LocalKnowledgeBase::new(kb_config).await {
            Ok(kb) => Arc::new(kb),
            Err(e) => {
                tracing::warn!(
                    "⚠️ No se pudo inicializar LocalKnowledgeBase con disco ({}), usando :memory:",
                    e
                );
                let mem_config = KnowledgeBaseConfig {
                    db_path: std::path::PathBuf::from(":memory:"),
                    ..Default::default()
                };
                Arc::new(
                    LocalKnowledgeBase::new(mem_config)
                        .await
                        .expect("Failed to initialize in-memory LocalKnowledgeBase"),
                )
            }
        };

        #[allow(deprecated)]
        let local_ai = Arc::new(LocalAiClassifier::new(LocalAiConfig::default()));
        let mut config = HybridRAGConfig::default();
        config.enable_metrics = true;
        config.enable_cost_tracking = true;

        let hybrid_rag = Arc::new(HybridRAG::new(local_ai, local_kb.clone(), config));
        let iaea_config = IksConfig::default();
        let iaea_scraper = Arc::new(IaeaKnowledgeScraper::new(iaea_config));

        Self {
            hybrid_rag,
            iaea_scraper,
            local_kb,
        }
    }
}

// === Handlers ===
pub async fn process_rag(
    req: web::Json<RAGProcessRequest>,
    state: web::Data<Arc<KnowledgeSynthesizerState>>,
) -> impl Responder {
    let start = std::time::Instant::now();
    let result = state
        .hybrid_rag
        .process_message(&req.query, &req.user_id)
        .await;
    let processing_time = start.elapsed();

    match result {
        Ok(rag_result) => {
            let summary = ProcessingSummary {
                total_latency_ms: processing_time.as_millis() as u64,
                local_ai_latency_us: rag_result.breakdown.local_ai_us,
                context_retrieval_us: rag_result.breakdown.context_retrieval_us,
                llm_call_us: rag_result.breakdown.llm_call_us,
                decision_logic_us: rag_result.breakdown.decision_logic_us,
                cost_usd: rag_result.cost_usd,
                savings_usd: rag_result.savings_usd,
                processing_path: format!("{:?}", rag_result.processing_path),
            };
            HttpResponse::Ok().json(RAGProcessResponse {
                result: rag_result,
                processing_summary: summary,
            })
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": format!("{}", e)
        })),
    }
}

pub async fn scrap_iaea(
    req: web::Json<IaeaScrapRequest>,
    state: web::Data<Arc<KnowledgeSynthesizerState>>,
) -> impl Responder {
    let category = &req.category;
    let result = state.iaea_scraper.scrap_iaea_publications(category).await;

    match result {
        Ok(publications) => {
            let mapped_pubs: Vec<IaeaPublication> = publications
                .into_iter()
                .map(|p| IaeaPublication {
                    publication_id: p.publication_id,
                    title: p.title,
                    authors: p.authors,
                    nuclear_category: format!("{:?}", p.nuclear_category),
                    isotopic_data: p.isotopic_data.map(|iso| IsotopicDataRef {
                        elements: iso.elements,
                        measurement_methods: iso.measurement_methods,
                        data_quality_score: iso.data_quality_score,
                    }),
                    protocols: p.protocols,
                    confidence_score: p.extraction_metadata.confidence_score,
                })
                .collect();

            HttpResponse::Ok().json(IaeaScrapResponse {
                count: mapped_pubs.len(),
                publications: mapped_pubs,
                category: category.clone(),
                extracted_at: Utc::now(),
            })
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e
        })),
    }
}

pub async fn extract_iaea_protocols(
    req: web::Json<IaeaProtocolsRequest>,
    state: web::Data<Arc<KnowledgeSynthesizerState>>,
) -> impl Responder {
    let category = &req.category;
    let result = state.iaea_scraper.extract_nuclear_protocols(category).await;

    match result {
        Ok(protocols) => {
            let mapped_protocols: Vec<NuclearProtocol> = protocols
                .into_iter()
                .map(|pr| NuclearProtocol {
                    protocol_id: pr.protocol_id,
                    name: pr.name,
                    category: format!("{:?}", pr.category),
                    description: pr.description,
                    implementation_steps: pr.implementation_steps,
                    compliance_standards: pr.compliance_standards,
                    effectiveness_score: pr.effectiveness_score,
                })
                .collect();

            HttpResponse::Ok().json(IaeaProtocolsResponse {
                count: mapped_protocols.len(),
                protocols: mapped_protocols,
                category: category.clone(),
            })
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e
        })),
    }
}

pub async fn sync_iaea(
    req: web::Json<IaeaSyncRequest>,
    state: web::Data<Arc<KnowledgeSynthesizerState>>,
) -> impl Responder {
    let source = match req.source.as_str() {
        "ENDF" => NuclearDataSource::ENDF,
        "NNDC" => NuclearDataSource::NNDC,
        "INIS" => NuclearDataSource::INIS,
        _ => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "Invalid source. Must be ENDF, NNDC, or INIS"
            }));
        }
    };

    let result = state.iaea_scraper.sync_iaea_database(source).await;

    match result {
        Ok(sync_data) => HttpResponse::Ok().json(IaeaSyncResponse {
            sync_id: sync_data.sync_id,
            source: format!("{:?}", sync_data.source),
            status: format!("{:?}", sync_data.sync_status),
            records_synced: sync_data.records_synced,
            last_sync: sync_data.last_sync,
            next_sync: sync_data.next_sync,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e
        })),
    }
}

pub async fn query_local(
    req: web::Json<LocalQueryRequest>,
    state: web::Data<Arc<KnowledgeSynthesizerState>>,
) -> impl Responder {
    let start = std::time::Instant::now();
    // Generar vector de embedding representativo (384 dimensiones)
    let words: Vec<&str> = req.query.split_whitespace().collect();
    let mut embedding = vec![0.0_f32; 384];
    for (i, word) in words.iter().enumerate() {
        let hash = word
            .bytes()
            .fold(0_u32, |acc, b| acc.wrapping_add(b as u32));
        let idx = (hash as usize) % 384;
        embedding[idx] += 1.0 / (i + 1) as f32;
    }

    let search_res = state.local_kb.semantic_search(&embedding, req.top_k).await;
    let query_time = start.elapsed();

    match search_res {
        Ok(results) => {
            let mapped_results: Vec<LocalSearchResult> = results
                .into_iter()
                .map(|r| LocalSearchResult {
                    chunk_id: r.chunk.id,
                    content: r.chunk.content,
                    similarity: r.similarity as f64,
                    source_document: r
                        .chunk
                        .metadata
                        .get("source")
                        .cloned()
                        .unwrap_or_else(|| "local_kb".to_string()),
                    metadata: serde_json::to_value(&r.chunk.metadata).unwrap_or_default(),
                })
                .collect();

            let total_results = mapped_results.len();
            HttpResponse::Ok().json(LocalQueryResponse {
                results: mapped_results,
                total_results,
                query_time_ms: query_time.as_millis() as u64,
            })
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": format!("Local search failed: {}", e)
        })),
    }
}

pub async fn get_knowledge_metrics(
    state: web::Data<Arc<KnowledgeSynthesizerState>>,
) -> impl Responder {
    let metrics = state.hybrid_rag.get_metrics().await;

    HttpResponse::Ok().json(KnowledgeMetricsResponse {
        total_queries_processed: metrics.total_processed,
        total_cost_usd: metrics.total_cost_usd,
        total_savings_usd: metrics.total_savings_usd,
        avg_latency_ms: if metrics.total_processed > 0 {
            metrics.total_latency_us as f64 / metrics.total_processed as f64 / 1000.0
        } else {
            0.0
        },
        accuracy_metrics: AccuracyMetrics {
            true_positives: metrics.accuracy_metrics.true_positives,
            false_positives: metrics.accuracy_metrics.false_positives,
            true_negatives: metrics.accuracy_metrics.true_negatives,
            false_negatives: metrics.accuracy_metrics.false_negatives,
            precision: metrics.accuracy_metrics.precision,
            recall: metrics.accuracy_metrics.recall,
            f1_score: metrics.accuracy_metrics.f1_score,
        },
        path_distribution: PathDistribution {
            local_only: *metrics.path_distribution.get("LocalOnly").unwrap_or(&0),
            local_with_context: *metrics
                .path_distribution
                .get("LocalWithContext")
                .unwrap_or(&0),
            local_with_llm: *metrics
                .path_distribution
                .get("LocalWithLLM")
                .unwrap_or(&0),
            hybrid_cascade: *metrics
                .path_distribution
                .get("HybridCascade")
                .unwrap_or(&0),
        },
        cost_efficiency: CostEfficiency {
            avg_cost_per_request: metrics.cost_efficiency.avg_cost_per_request,
            avg_savings_per_request: metrics.cost_efficiency.avg_savings_per_request,
            cost_percentage_local: metrics.cost_efficiency.cost_percentage_local,
            cost_percentage_llm: metrics.cost_efficiency.cost_percentage_llm,
            roi_multiplier: metrics.cost_efficiency.roi_multiplier,
        },
    })
}

// === Route Configuration ===
pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/knowledge")
            .route("/rag/process", web::post().to(process_rag))
            .route("/iaea/scrap", web::post().to(scrap_iaea))
            .route("/iaea/protocols", web::post().to(extract_iaea_protocols))
            .route("/iaea/sync", web::post().to(sync_iaea))
            .route("/local/query", web::post().to(query_local))
            .route("/metrics", web::get().to(get_knowledge_metrics)),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_knowledge_synthesizer_state_init() {
        let state = KnowledgeSynthesizerState::new().await;
        let metrics = state.hybrid_rag.get_metrics().await;
        assert_eq!(metrics.total_processed, 0);
    }
}
