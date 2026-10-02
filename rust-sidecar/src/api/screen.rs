//! Screen capture streaming API
//!
//! Provides real-time screen capture analysis using WebSocket

use actix_web::{web, HttpRequest, HttpResponse};
use actix_web_actors::ws;
use actix::{Actor, ActorContext, StreamHandler};
use serde::{Deserialize, Serialize};

/// Screen capture message from client
#[derive(Deserialize)]
struct ScreenFrameMessage {
    frame_data: String, // Base64 encoded
    timestamp: u64,
    frame_number: u32,
}

/// Analysis result for a frame
#[derive(Serialize)]
struct FrameAnalysisResult {
    frame_number: u32,
    timestamp: u64,
    analysis: String,
    objects_detected: Vec<String>,
    confidence: f64,
}

/// WebSocket actor for screen capture streaming
struct ScreenCaptureWebSocket {
    frame_count: u32,
}

impl ScreenCaptureWebSocket {
    fn new() -> Self {
        Self { frame_count: 0 }
    }
}

impl Actor for ScreenCaptureWebSocket {
    type Context = ws::WebsocketContext<Self>;
}

impl StreamHandler<Result<ws::Message, ws::ProtocolError>> for ScreenCaptureWebSocket {
    fn handle(&mut self, msg: Result<ws::Message, ws::ProtocolError>, ctx: &mut Self::Context) {
        match msg {
            Ok(ws::Message::Ping(msg)) => {
                ctx.pong(&msg);
            }
            Ok(ws::Message::Text(text)) => {
                // Parse screen frame message
                if let Ok(_frame_msg) = serde_json::from_str::<ScreenFrameMessage>(&text) {
                    self.frame_count += 1;

                    // Analyze frame
                    let analysis = format!(
                        "📷 Frame #{} - Análisis en tiempo real (implementación pendiente)",
                        self.frame_count
                    );

                    let result = FrameAnalysisResult {
                        frame_number: self.frame_count,
                        timestamp: chrono::Utc::now().timestamp_millis() as u64,
                        analysis,
                        objects_detected: vec!["Objeto 1".to_string(), "Objeto 2".to_string()],
                        confidence: 0.95,
                    };

                    if let Ok(json) = serde_json::to_string(&result) {
                        ctx.text(json);
                    }
                }
            }
            Ok(ws::Message::Binary(bin)) => {
                // Handle binary frame data
                self.frame_count += 1;
                println!("Received binary frame #{} ({} bytes)", self.frame_count, bin.len());
            }
            Ok(ws::Message::Close(reason)) => {
                ctx.close(reason);
                ctx.stop();
            }
            _ => {}
        }
    }
}

/// Configure screen capture routes
pub fn configure_screen_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/stream", web::get().to(screen_capture_ws));
}

/// Screen capture WebSocket endpoint
async fn screen_capture_ws(
    req: HttpRequest,
    stream: web::Payload,
) -> Result<HttpResponse, actix_web::Error> {
    let ws = ScreenCaptureWebSocket::new();
    let resp = ws::start(ws, &req, stream)?;
    Ok(resp)
}
