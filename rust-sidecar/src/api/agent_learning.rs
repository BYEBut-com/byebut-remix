//! Agent Learning API - Endpoints for agent to output suggestions and insights
//!
//! This module provides HTTP endpoints for the autonomous agent to
//! communicate its learning, suggestions, and detected issues.

use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;

use crate::autonomous::AutonomousAgent;

#[derive(Debug, Deserialize)]
pub struct SuggestionRequest {
    pub category: String,
    pub severity: String,
    pub message: String,
    pub suggested_fix: Option<String>,
    pub file_path: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct SuggestionResponse {
    pub success: bool,
    pub message: String,
    pub suggestion_id: String,
}

#[derive(Debug, Serialize)]
pub struct AgentLearningStatus {
    pub observations_count: usize,
    pub decisions_count: usize,
    pub lessons_count: usize,
    pub last_updated: String,
    pub recent_observations: Vec<String>,
}

/// POST /api/agent/suggestions - Submit a suggestion from the agent
pub async fn submit_suggestion(
    agent: web::Data<Arc<Mutex<AutonomousAgent>>>,
    req: web::Json<SuggestionRequest>,
) -> impl Responder {
    let suggestion_id = uuid::Uuid::new_v4().to_string();
    let timestamp = Utc::now().format("%Y-%m-%d %H:%M:%S UTC").to_string();

    // Log to agent memory
    let mut agent = agent.lock().await;
    let observation = format!("Agent suggestion [{}]: {}", req.category, req.message);
    let decision = format!("Record suggestion with severity: {}", req.severity);
    let lesson = format!("Track {} suggestions for pattern analysis", req.category);

    agent.add_memory(&observation, &decision, &lesson);

    // Write to suggestions file
    let suggestions_path =
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("agent_suggestions.md");

    let entry = format!(
        "\n## [{}] Agent Suggestion #{}\n- **Category**: {}\n- **Severity**: {}\n- **Message**: {}\n- **File**: {:?}\n- **Suggested Fix**: {}\n",
        timestamp,
        suggestion_id,
        req.category,
        req.severity,
        req.message,
        req.file_path,
        req.suggested_fix.as_deref().unwrap_or("None provided")
    );

    if let Ok(mut content) = std::fs::read_to_string(&suggestions_path) {
        content.push_str(&entry);
        let _ = std::fs::write(&suggestions_path, content);
    } else {
        let header = "# Agent Suggestions & Activity Log\n\nThis file contains real-time observations and suggestions from the Rust agent.\n";
        let initial_content = format!("{}{}", header, entry);
        let _ = std::fs::write(&suggestions_path, initial_content);
    }

    HttpResponse::Ok().json(SuggestionResponse {
        success: true,
        message: "Suggestion recorded successfully".to_string(),
        suggestion_id,
    })
}

/// GET /api/agent/learning-status - Get current learning status
pub async fn get_learning_status(agent: web::Data<Arc<Mutex<AutonomousAgent>>>) -> impl Responder {
    let agent = agent.lock().await;
    let status = agent.status();

    let learning_status = AgentLearningStatus {
        observations_count: status.memory.observations.len(),
        decisions_count: status.memory.decisions.len(),
        lessons_count: status.memory.lessons.len(),
        last_updated: Utc::now().to_rfc3339(),
        recent_observations: status
            .memory
            .observations
            .iter()
            .rev()
            .take(5)
            .cloned()
            .collect(),
    };

    HttpResponse::Ok().json(learning_status)
}

/// POST /api/agent/log-decision - Log a development decision
pub async fn log_decision(
    agent: web::Data<Arc<Mutex<AutonomousAgent>>>,
    req: web::Json<serde_json::Value>,
) -> impl Responder {
    let context = req
        .get("context")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown");
    let decision = req
        .get("decision")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown");
    let rationale = req
        .get("rationale")
        .and_then(|v| v.as_str())
        .unwrap_or("none");

    let mut agent = agent.lock().await;
    let observation = format!("Decision made: {}", decision);
    let agent_decision = format!("Context: {}, Rationale: {}", context, rationale);
    let lesson = format!("Track decisions in {} context", context);

    agent.add_memory(&observation, &agent_decision, &lesson);

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "message": "Decision logged successfully"
    }))
}

#[derive(Debug, Deserialize, Serialize)]
pub struct LearningMetricsPayload {
    pub latency: f64,
    pub confidence: f64,
    pub domain: String,
    pub modality: String,
    pub success: bool,
    /// Nombre del agente que ejecutó (opcional, default "external").
    #[serde(default)]
    pub agent_name: Option<String>,
    /// Dominio del agente emisor: swarm|autonomous|biological|blockchain|meta_system.
    #[serde(default)]
    pub agent_domain: Option<String>,
    /// Tipo de tarea ejecutada (para contexto del evento).
    #[serde(default)]
    pub task_type: Option<String>,
    /// Insight opcional extraído por el agente.
    #[serde(default)]
    pub insight: Option<String>,
    /// Tags adicionales de clasificación.
    #[serde(default)]
    pub tags: Vec<String>,
}

/// POST /api/v1/learning/metrics - Recibir métricas del Neural Learning Bridge / Express
///
/// Cierra el loop de aprendizaje: cada métrica recibida se convierte en
/// un `AgentLearningEvent` y se envía al CohesionBridge global, que lo
/// captura en MultiAgentCapture + CrossAgentLearning + KnowledgeGraph
/// (via `submit_learning_event`). Antes este endpoint solo logueaba y
/// descartaba — el loop quedaba abierto (2026-11-18).
pub async fn receive_learning_metrics(
    metrics: web::Json<LearningMetricsPayload>,
) -> impl Responder {
    use crate::modules::cohesion_bridge::global_bridge;
    use crate::modules::neural_learning_types::{
        AgentLearningDomain, AgentLearningEvent, LearningDomain, LearningRequest,
    };

    tracing::info!(
        "[AgentLearning API] Metrics received: domain={}, modality={}, latency={}ms, confidence={:.2}, success={}",
        metrics.domain, metrics.modality, metrics.latency, metrics.confidence, metrics.success
    );

    let agent_name = metrics
        .agent_name
        .clone()
        .unwrap_or_else(|| "external".to_string());
    let agent_domain = metrics
        .agent_domain
        .as_deref()
        .and_then(AgentLearningDomain::from_str)
        .unwrap_or(AgentLearningDomain::Autonomous);
    let learning_domain =
        LearningDomain::from_str(&metrics.domain).unwrap_or(LearningDomain::Performance);

    let task_type = metrics.task_type.as_deref().unwrap_or("unknown");
    let question = format!(
        "{} execution {} — {}ms, confidence {:.2}, success={}",
        metrics.modality, task_type, metrics.latency, metrics.confidence, metrics.success
    );
    let mut event = AgentLearningEvent::new(
        agent_name.clone(),
        agent_domain,
        learning_domain,
        question.clone(),
    );
    event.confidence = metrics.confidence.clamp(0.0, 1.0);
    if let Some(insight) = &metrics.insight {
        event = event.with_insight(insight.clone());
    }
    event.tags = {
        let mut t = vec![
            "execution".to_string(),
            metrics.modality.clone(),
            if metrics.success {
                "success"
            } else {
                "failure"
            }
            .to_string(),
        ];
        t.extend(metrics.tags.iter().cloned());
        t
    };
    event
        .metrics
        .insert("latency_ms".to_string(), metrics.latency);
    event.metrics.insert(
        "success".to_string(),
        if metrics.success { 1.0 } else { 0.0 },
    );

    // Alimentar el loop: capture → cross-learning → knowledge graph.
    let bridge = global_bridge();
    bridge.submit_learning_event(event).await;

    // Wave-2 wiring: encolar un LearningRequest para el batch shipping de
    // LearningQueue (productor real del loop learning_queue → agent learn).
    // Fail-open: si la cola no está inicializada o falla, la métrica ya
    // quedó registrada en el bridge — nunca rompemos el endpoint por la cola.
    if let Some(queue) = crate::modules::learning_queue::global_learning_queue() {
        let mut request = LearningRequest::new(learning_domain, question);
        request
            .metadata
            .insert("agent_name".to_string(), agent_name);
        request
            .metadata
            .insert("agent_domain".to_string(), format!("{:?}", agent_domain));
        request
            .metadata
            .insert("modality".to_string(), metrics.modality.clone());
        request
            .metadata
            .insert("task_type".to_string(), task_type.to_string());
        request
            .metadata
            .insert("success".to_string(), metrics.success.to_string());
        if let Err(e) = queue.enqueue(request).await {
            tracing::warn!("[AgentLearning API] LearningQueue enqueue failed: {}", e);
        }
    }

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "recorded": true,
        "learned": true,
        "timestamp": Utc::now().to_rfc3339()
    }))
}

// ─── Webhook registration (wave-2: cierra el loop WebhookManager) ────────────

#[derive(Debug, Deserialize)]
pub struct RegisterWebhookRequest {
    pub url: String,
    /// Eventos suscriptos (nombres del enum WebhookEvent, ej "SecurityAlert").
    #[serde(default)]
    pub events: Vec<String>,
    /// User scope de los webhooks; default = sistema (Uuid::nil()), que es
    /// el scope que usa el dispatch de SecurityAlert desde LearningEngine.
    #[serde(default)]
    pub user_id: Option<String>,
    #[serde(default)]
    pub secret: Option<String>,
}

/// POST /api/v1/learning/webhooks — registrar webhook.
pub async fn register_learning_webhook(
    manager: web::Data<Arc<crate::modules::webhook_system::WebhookManager>>,
    req: web::Json<RegisterWebhookRequest>,
) -> impl Responder {
    use crate::modules::webhook_system::{WebhookConfig, WebhookEvent};

    let user_id = req
        .user_id
        .as_deref()
        .and_then(|s| uuid::Uuid::parse_str(s).ok())
        .unwrap_or_else(uuid::Uuid::nil);

    // WebhookEvent usa serde snake_case ("security_alert"); aceptar también
    // PascalCase ("SecurityAlert") normalizando a snake_case.
    fn to_snake_case(s: &str) -> String {
        let mut out = String::with_capacity(s.len() + 4);
        for (i, c) in s.chars().enumerate() {
            if c.is_uppercase() && i > 0 {
                out.push('_');
            }
            out.push(c.to_ascii_lowercase());
        }
        out
    }

    let mut events = Vec::new();
    for name in &req.events {
        let snake = to_snake_case(name);
        match serde_json::from_value::<WebhookEvent>(serde_json::Value::String(snake)) {
            Ok(event) => events.push(event),
            Err(_) => {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "success": false,
                    "error": format!("Unknown webhook event: {}", name)
                }));
            }
        }
    }
    if events.is_empty() {
        events.push(WebhookEvent::SecurityAlert);
    }

    let config = WebhookConfig {
        id: uuid::Uuid::new_v4(),
        user_id,
        url: req.url.clone(),
        events,
        secret: req
            .secret
            .clone()
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string()),
        active: true,
        created_at: Utc::now(),
        last_triggered: None,
        failure_count: 0,
    };

    match manager.register_webhook(config) {
        Ok(id) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "webhook_id": id,
            "user_id": user_id,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": e.to_string(),
        })),
    }
}

/// GET /api/v1/learning/webhooks?user_id= — listar webhooks de un scope.
pub async fn list_learning_webhooks(
    manager: web::Data<Arc<crate::modules::webhook_system::WebhookManager>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let user_id = query
        .get("user_id")
        .and_then(|s| uuid::Uuid::parse_str(s).ok())
        .unwrap_or_else(uuid::Uuid::nil);
    match manager.get_user_webhooks(user_id) {
        Ok(webhooks) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "webhooks": webhooks.iter().map(|w| serde_json::json!({
                "id": w.id,
                "url": w.url,
                "events": w.events,
                "active": w.active,
                "failure_count": w.failure_count,
                "created_at": w.created_at,
            })).collect::<Vec<_>>(),
        })),
        // WebhookNotFound = scope sin webhooks registrados → lista vacía, no error.
        Err(crate::modules::webhook_system::WebhookError::WebhookNotFound(_)) => HttpResponse::Ok()
            .json(serde_json::json!({
                "success": true,
                "webhooks": Vec::<serde_json::Value>::new(),
            })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "error": e.to_string(),
        })),
    }
}

/// DELETE /api/v1/learning/webhooks/:id — desregistrar webhook.
pub async fn delete_learning_webhook(
    manager: web::Data<Arc<crate::modules::webhook_system::WebhookManager>>,
    path: web::Path<String>,
) -> impl Responder {
    let id = match uuid::Uuid::parse_str(&path) {
        Ok(id) => id,
        Err(_) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false,
                "error": "Invalid webhook id"
            }));
        }
    };
    match manager.unregister_webhook(id) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "success": true })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": e.to_string(),
        })),
    }
}

pub fn agent_learning_routes() -> actix_web::Scope {
    web::scope("/agent/learning")
        .route("/suggestions", web::post().to(submit_suggestion))
        .route("/status", web::get().to(get_learning_status))
        .route("/log-decision", web::post().to(log_decision))
        .route("/metrics", web::post().to(receive_learning_metrics))
        .route("/webhooks", web::post().to(register_learning_webhook))
        .route("/webhooks", web::get().to(list_learning_webhooks))
        .route("/webhooks/{id}", web::delete().to(delete_learning_webhook))
}
