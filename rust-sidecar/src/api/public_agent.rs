//! Public Agent API
//!
//! API endpoints for the Public Autonomous Agent
//! This provides internal dashboard access to the agent

use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use crate::public_agent::{PublicAutonomousAgent, PublicSearchConfig};
use std::sync::Arc;

/// Request to solve a problem
#[derive(Debug, Deserialize)]
pub struct SolveProblemRequest {
    pub problem: String,
    pub max_results: Option<usize>,
}

/// Response from solving a problem
#[derive(Debug, Serialize)]
pub struct SolveProblemResponse {
    pub success: bool,
    pub decision: Option<crate::public_agent::AgentDecision>,
    pub error: Option<String>,
}

/// Request to search
#[derive(Debug, Deserialize)]
pub struct SearchRequest {
    pub query: String,
    pub max_results: Option<usize>,
}

/// Response from search
#[derive(Debug, Serialize)]
pub struct SearchResponse {
    pub success: bool,
    pub results: Vec<crate::public_agent::SearchResult>,
    pub error: Option<String>,
}

/// Get decision history
#[derive(Debug, Serialize)]
pub struct HistoryResponse {
    pub success: bool,
    pub history: Vec<crate::public_agent::AgentDecision>,
    pub error: Option<String>,
}

/// API Handler for Public Agent
pub struct PublicAgentApiHandler {
    agent: Arc<PublicAutonomousAgent>,
}

impl PublicAgentApiHandler {
    pub fn new(agent: Arc<PublicAutonomousAgent>) -> Self {
        Self { agent }
    }
}

/// Solve problem endpoint
pub async fn solve_problem(
    _handler: web::Data<PublicAgentApiHandler>,
    body: web::Json<SolveProblemRequest>,
) -> HttpResponse {
    let config = PublicSearchConfig {
        max_results: body.max_results.unwrap_or(15),
        use_stackoverflow: true,
        use_github: true,
        use_wikipedia: true,
        use_hackernews: true,
    };

    let temp_agent = Arc::new(PublicAutonomousAgent::new(config));
    
    match temp_agent.solve_problem(body.problem.clone()).await {
        Ok(decision) => HttpResponse::Ok().json(SolveProblemResponse {
            success: true,
            decision: Some(decision),
            error: None,
        }),
        Err(e) => HttpResponse::BadRequest().json(SolveProblemResponse {
            success: false,
            decision: None,
            error: Some(e.to_string()),
        }),
    }
}

/// Search endpoint
pub async fn search(
    _handler: web::Data<PublicAgentApiHandler>,
    body: web::Json<SearchRequest>,
) -> HttpResponse {
    let config = PublicSearchConfig {
        max_results: body.max_results.unwrap_or(15),
        use_stackoverflow: true,
        use_github: true,
        use_wikipedia: true,
        use_hackernews: true,
    };

    let temp_agent = Arc::new(PublicAutonomousAgent::new(config));
    
    match temp_agent.search_public(body.query.clone()).await {
        Ok(results) => HttpResponse::Ok().json(SearchResponse {
            success: true,
            results,
            error: None,
        }),
        Err(e) => HttpResponse::BadRequest().json(SearchResponse {
            success: false,
            results: vec![],
            error: Some(e.to_string()),
        }),
    }
}

/// Handler for code analysis endpoint
pub async fn analyze_code_endpoint(
    _handler: web::Data<PublicAgentApiHandler>,
) -> HttpResponse {
    let config = PublicSearchConfig {
        max_results: 15,
        use_stackoverflow: true,
        use_github: true,
        use_wikipedia: true,
        use_hackernews: true,
    };
    
    let agent = PublicAutonomousAgent::new(config);
    let general_knowledge = agent.get_general_knowledge_sync();
    
    let analysis = agent.perform_code_analysis_sync(&general_knowledge);
    
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "analysis": analysis
    }))
}

/// Get history endpoint
pub async fn get_history(
    handler: web::Data<PublicAgentApiHandler>,
) -> HttpResponse {
    let history = handler.agent.get_decision_history().await;
    
    HttpResponse::Ok().json(HistoryResponse {
        success: true,
        history,
        error: None,
    })
}

/// Clear history endpoint
pub async fn clear_history(
    handler: web::Data<PublicAgentApiHandler>,
) -> HttpResponse {
    handler.agent.clear_decision_history().await;
    
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "message": "History cleared"
    }))
}

/// Configure public agent routes
pub fn public_agent_routes() -> actix_web::Scope {
    web::scope("/public-agent")
        .route("/solve", web::post().to(solve_problem))
        .route("/search", web::post().to(search))
        .route("/analyze-code", web::post().to(analyze_code_endpoint))
        .route("/history", web::get().to(get_history))
        .route("/history/clear", web::post().to(clear_history))
}