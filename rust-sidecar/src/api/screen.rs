//! Screen capture streaming API
//!
//! Provides real-time screen capture analysis using WebSocket

use actix::{Actor, ActorContext, StreamHandler};
use actix_web::{web, HttpRequest, HttpResponse};
use actix_web_actors::ws;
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
                if let Ok(frame_msg) = serde_json::from_str::<ScreenFrameMessage>(&text) {
                    if frame_msg.frame_data.is_empty() {
                        return;
                    }
                    let frame_number = if frame_msg.frame_number == 0 {
                        self.frame_count.saturating_add(1)
                    } else {
                        frame_msg.frame_number
                    };
                    self.frame_count = self.frame_count.max(frame_number);

                    // Analyze frame
                    let analysis = format!(
                        "📷 Frame #{} - Análisis pendiente ({} bytes)",
                        frame_number,
                        frame_msg.frame_data.len()
                    );

                    let result = FrameAnalysisResult {
                        frame_number,
                        timestamp: frame_msg.timestamp,
                        analysis,
                        objects_detected: Vec::new(),
                        confidence: 0.0,
                    };

                    if let Ok(json) = serde_json::to_string(&result) {
                        ctx.text(json);
                    }
                }
            }
            Ok(ws::Message::Binary(bin)) => {
                // Handle binary frame data
                self.frame_count += 1;
                println!(
                    "Received binary frame #{} ({} bytes)",
                    self.frame_count,
                    bin.len()
                );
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
