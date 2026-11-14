//! Screen capture streaming API
//!
//! Provides real-time screen capture analysis using WebSocket
//! Enhanced for GIF generation with region capture and frame buffering

use actix::{Actor, ActorContext, StreamHandler};
use actix_web::{web, HttpRequest, HttpResponse};
use actix_web_actors::ws;
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;

/// Screen capture message from client
#[derive(Deserialize)]
struct ScreenFrameMessage {
    frame_data: String, // Base64 encoded
    timestamp: u64,
    frame_number: u32,
    region: Option<ScreenRegion>, // Optional region capture
    gif_mode: bool,               // GIF generation mode
}

/// Screen region for capture
#[derive(Deserialize, Serialize, Clone)]
struct ScreenRegion {
    x: u32,
    y: u32,
    width: u32,
    height: u32,
}

/// Analysis result for a frame
#[derive(Serialize)]
struct FrameAnalysisResult {
    frame_number: u32,
    timestamp: u64,
    analysis: String,
    objects_detected: Vec<String>,
    confidence: f64,
    region: Option<ScreenRegion>,
}

/// GIF recording state
#[derive(Clone)]
struct GifRecordingState {
    is_recording: bool,
    fps: u32,
    max_frames: usize,
    frames: VecDeque<String>, // Buffered frames
    start_timestamp: u64,
}

/// WebSocket actor for screen capture streaming
struct ScreenCaptureWebSocket {
    frame_count: u32,
    gif_state: GifRecordingState,
}

impl ScreenCaptureWebSocket {
    fn new() -> Self {
        Self {
            frame_count: 0,
            gif_state: GifRecordingState {
                is_recording: false,
                fps: 10,
                max_frames: 300, // 30s @ 10fps
                frames: VecDeque::with_capacity(300),
                start_timestamp: 0,
            },
        }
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
                // Parse control messages
                if let Ok(control) = serde_json::from_str::<ScreenControlMessage>(&text) {
                    self.handle_control_message(control, ctx);
                    return;
                }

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

                    // GIF mode: buffer frames
                    if frame_msg.gif_mode && self.gif_state.is_recording {
                        if self.gif_state.frames.len() < self.gif_state.max_frames {
                            self.gif_state
                                .frames
                                .push_back(frame_msg.frame_data.clone());
                        }
                    }

                    // Analyze frame - Basic content analysis
                    let data_size = frame_msg.frame_data.len();
                    let (analysis, objects_detected, confidence) = if data_size > 1000 {
                        (
                            format!("📷 Frame #{} - Captura de pantalla recibida ({} bytes). Análisis básico: posible contenido de UI o código. Para detección avanzada de objetos, texto (OCR), y análisis semántico, se requiere integración con módulo de visión.", frame_number, data_size),
                            vec!["screen_content".to_string(), "ui_elements".to_string()],
                            0.7,
                        )
                    } else {
                        (
                            format!(
                                "📷 Frame #{} - Datos insuficientes para análisis ({} bytes)",
                                frame_number, data_size
                            ),
                            vec![],
                            0.0,
                        )
                    };

                    let result = FrameAnalysisResult {
                        frame_number,
                        timestamp: frame_msg.timestamp,
                        analysis,
                        objects_detected,
                        confidence,
                        region: frame_msg.region,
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

impl ScreenCaptureWebSocket {
    fn handle_control_message(
        &mut self,
        control: ScreenControlMessage,
        ctx: &mut ws::WebsocketContext<Self>,
    ) {
        match control.action.as_str() {
            "start_gif_recording" => {
                self.gif_state.is_recording = true;
                self.gif_state.frames.clear();
                self.gif_state.start_timestamp = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap()
                    .as_secs() as u64;
                if let Some(fps) = control.fps {
                    self.gif_state.fps = fps;
                }
                ctx.text(
                    serde_json::json!({
                        "type": "gif_recording_started",
                        "fps": self.gif_state.fps,
                        "max_frames": self.gif_state.max_frames
                    })
                    .to_string(),
                );
            }
            "stop_gif_recording" => {
                self.gif_state.is_recording = false;
                let frames: Vec<String> = self.gif_state.frames.drain(..).collect();
                ctx.text(
                    serde_json::json!({
                        "type": "gif_recording_stopped",
                        "frame_count": frames.len(),
                        "frames": frames
                    })
                    .to_string(),
                );
            }
            _ => {}
        }
    }
}

/// Control message for screen capture
#[derive(Deserialize)]
struct ScreenControlMessage {
    action: String, // "start_gif_recording", "stop_gif_recording"
    fps: Option<u32>,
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
