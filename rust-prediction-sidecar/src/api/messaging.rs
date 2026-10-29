//! Messaging Bus — Pub/Sub inter-sidecar (in-process para dev interno)
//!
//! Expone:
//!   POST /api/v1/messaging/publish
//!   POST /api/v1/messaging/subscribe
//!   GET  /api/v1/messaging/status

use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, RwLock};
use tracing::info;
use uuid::Uuid;

// ─── State ────────────────────────────────────────────────────────────────────

/// Un mensaje en el bus
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BusMessage {
    pub id: String,
    pub topic: String,
    pub payload: Value,
    pub sender: Option<String>,
    pub published_at: String,
}

/// Subscripción registrada (en-memory para dev)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Subscription {
    pub id: String,
    pub topic: String,
    pub subscriber: String,
    pub created_at: String,
}

pub struct MessagingState {
    /// topic → cola de mensajes (máx 200 por topic)
    queues: RwLock<HashMap<String, VecDeque<BusMessage>>>,
    subscriptions: RwLock<Vec<Subscription>>,
    total_published: std::sync::atomic::AtomicU64,
}

impl MessagingState {
    pub fn new() -> Self {
        Self {
            queues: RwLock::new(HashMap::new()),
            subscriptions: RwLock::new(Vec::new()),
            total_published: std::sync::atomic::AtomicU64::new(0),
        }
    }
}

// ─── Request / Response types ─────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
struct PublishRequest {
    topic: String,
    payload: Value,
    sender: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SubscribeRequest {
    topic: String,
    subscriber: String,
}

#[derive(Debug, Deserialize)]
struct ConsumeRequest {
    topic: String,
    subscriber: String,
    /// Número máximo de mensajes a consumir (default 10, max 100)
    limit: Option<usize>,
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

/// POST /api/v1/messaging/publish
async fn publish_handler(
    req: web::Json<PublishRequest>,
    state: web::Data<Arc<MessagingState>>,
) -> impl Responder {
    let topic = req.topic.trim().to_string();
    if topic.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "missing_field",
            "message": "topic is required"
        }));
    }

    let msg = BusMessage {
        id: Uuid::new_v4().to_string(),
        topic: topic.clone(),
        payload: req.payload.clone(),
        sender: req.sender.clone(),
        published_at: Utc::now().to_rfc3339(),
    };

    {
        let mut queues = state
            .queues
            .write()
            .unwrap_or_else(|p| p.into_inner());
        let queue = queues.entry(topic.clone()).or_insert_with(VecDeque::new);
        queue.push_back(msg.clone());
        if queue.len() > 200 {
            queue.pop_front(); // backpressure: drop oldest
        }
    }

    let total = state
        .total_published
        .fetch_add(1, std::sync::atomic::Ordering::Relaxed)
        + 1;

    info!("[Messaging] Published to '{}' (total={})", topic, total);

    HttpResponse::Ok().json(serde_json::json!({
        "status": "published",
        "message_id": msg.id,
        "topic": topic,
        "total_published": total,
        "timestamp": msg.published_at,
    }))
}

/// POST /api/v1/messaging/subscribe
async fn subscribe_handler(
    req: web::Json<SubscribeRequest>,
    state: web::Data<Arc<MessagingState>>,
) -> impl Responder {
    let topic = req.topic.trim().to_string();
    let subscriber = req.subscriber.trim().to_string();

    if topic.is_empty() || subscriber.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "missing_field",
            "message": "topic and subscriber are required"
        }));
    }

    let sub = Subscription {
        id: Uuid::new_v4().to_string(),
        topic: topic.clone(),
        subscriber: subscriber.clone(),
        created_at: Utc::now().to_rfc3339(),
    };

    {
        let mut subs = state
            .subscriptions
            .write()
            .unwrap_or_else(|p| p.into_inner());
        // Evitar duplicados
        let already = subs
            .iter()
            .any(|s| s.topic == topic && s.subscriber == subscriber);
        if !already {
            subs.push(sub.clone());
        }
    }

    info!(
        "[Messaging] '{}' subscribed to '{}'",
        subscriber, topic
    );

    HttpResponse::Ok().json(serde_json::json!({
        "status": "subscribed",
        "subscription_id": sub.id,
        "topic": topic,
        "subscriber": subscriber,
        "timestamp": sub.created_at,
    }))
}

/// POST /api/v1/messaging/consume  — consume mensajes de una cola
async fn consume_handler(
    req: web::Json<ConsumeRequest>,
    state: web::Data<Arc<MessagingState>>,
) -> impl Responder {
    let topic = req.topic.trim().to_string();
    let limit = req.limit.unwrap_or(10).min(100);

    let messages: Vec<BusMessage> = {
        let mut queues = state
            .queues
            .write()
            .unwrap_or_else(|p| p.into_inner());
        let queue = queues.entry(topic.clone()).or_insert_with(VecDeque::new);
        let take = limit.min(queue.len());
        queue.drain(..take).collect()
    };

    HttpResponse::Ok().json(serde_json::json!({
        "topic": topic,
        "subscriber": req.subscriber,
        "messages": messages,
        "count": messages.len(),
        "timestamp": Utc::now().to_rfc3339(),
    }))
}

/// GET /api/v1/messaging/status
async fn status_handler(state: web::Data<Arc<MessagingState>>) -> impl Responder {
    let queues = state
        .queues
        .read()
        .unwrap_or_else(|p| p.into_inner());
    let subs = state
        .subscriptions
        .read()
        .unwrap_or_else(|p| p.into_inner());

    let topic_stats: serde_json::Value = queues
        .iter()
        .map(|(t, q)| {
            (
                t.clone(),
                serde_json::json!({ "queued_messages": q.len() }),
            )
        })
        .collect::<serde_json::Map<_, _>>()
        .into();

    HttpResponse::Ok().json(serde_json::json!({
        "status": "operational",
        "service": "rust-prediction-sidecar/messaging",
        "total_published": state.total_published.load(std::sync::atomic::Ordering::Relaxed),
        "active_subscriptions": subs.len(),
        "topics": topic_stats,
        "timestamp": Utc::now().to_rfc3339(),
    }))
}

// ─── Config ───────────────────────────────────────────────────────────────────

pub fn configure_messaging(
    cfg: &mut web::ServiceConfig,
    messaging_state: Arc<MessagingState>,
) {
    cfg.app_data(web::Data::new(messaging_state))
        .route(
            "/api/v1/messaging/publish",
            web::post().to(publish_handler),
        )
        .route(
            "/api/v1/messaging/subscribe",
            web::post().to(subscribe_handler),
        )
        .route(
            "/api/v1/messaging/consume",
            web::post().to(consume_handler),
        )
        .route(
            "/api/v1/messaging/status",
            web::get().to(status_handler),
        );
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{body::to_bytes, http::StatusCode, test, App};

    #[actix_web::test]
    async fn publish_returns_message_id() {
        let state = Arc::new(MessagingState::new());
        let app = test::init_service(
            App::new().configure(|cfg| configure_messaging(cfg, state.clone()))
        ).await;

        let req = test::TestRequest::post()
            .uri("/api/v1/messaging/publish")
            .set_json(serde_json::json!({
                "topic": "test.predictions",
                "payload": { "action": "analyze" },
                "sender": "unit-test"
            }))
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::OK);
        let body: serde_json::Value =
            serde_json::from_slice(&to_bytes(resp.into_body()).await.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(body["status"], "published");
        assert!(body["message_id"].as_str().is_some());
    }

    #[actix_web::test]
    async fn subscribe_and_consume_roundtrip() {
        let state = Arc::new(MessagingState::new());
        let app = test::init_service(
            App::new().configure(|cfg| configure_messaging(cfg, state.clone()))
        ).await;

        // Subscribe
        let sub_req = test::TestRequest::post()
            .uri("/api/v1/messaging/subscribe")
            .set_json(serde_json::json!({
                "topic": "test.topic",
                "subscriber": "sidecar-a"
            }))
            .to_request();
        let sub_resp = test::call_service(&app, sub_req).await;
        assert_eq!(sub_resp.status(), StatusCode::OK);

        // Publish a message
        let pub_req = test::TestRequest::post()
            .uri("/api/v1/messaging/publish")
            .set_json(serde_json::json!({
                "topic": "test.topic",
                "payload": { "data": 42 }
            }))
            .to_request();
        test::call_service(&app, pub_req).await;

        // Consume
        let cons_req = test::TestRequest::post()
            .uri("/api/v1/messaging/consume")
            .set_json(serde_json::json!({
                "topic": "test.topic",
                "subscriber": "sidecar-a",
                "limit": 5
            }))
            .to_request();
        let cons_resp = test::call_service(&app, cons_req).await;
        assert_eq!(cons_resp.status(), StatusCode::OK);
        let body: serde_json::Value =
            serde_json::from_slice(&to_bytes(cons_resp.into_body()).await.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(body["count"], 1);
    }

    #[actix_web::test]
    async fn status_reports_operational() {
        let state = Arc::new(MessagingState::new());
        let app = test::init_service(
            App::new().configure(|cfg| configure_messaging(cfg, state.clone()))
        ).await;

        let req = test::TestRequest::get()
            .uri("/api/v1/messaging/status")
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::OK);
        let body: serde_json::Value =
            serde_json::from_slice(&to_bytes(resp.into_body()).await.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(body["status"], "operational");
    }

    #[actix_web::test]
    async fn publish_missing_topic_returns_400() {
        let state = Arc::new(MessagingState::new());
        let app = test::init_service(
            App::new().configure(|cfg| configure_messaging(cfg, state.clone()))
        ).await;

        let req = test::TestRequest::post()
            .uri("/api/v1/messaging/publish")
            .set_json(serde_json::json!({ "payload": {} }))
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    }
}