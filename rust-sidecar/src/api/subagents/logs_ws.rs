use actix_web::{web, HttpRequest, HttpResponse, Error};
use actix_ws::{Message, CloseCode};
use futures_util::StreamExt as _;
use crate::autonomous::subagents::streaming_subagent::{GLOBAL_HUB, LogEntry};
use std::sync::Arc;
use tracing::info;

/// WebSocket handler que hace streaming de LogEntry en tiempo real al cliente.
///
/// ## Flujo
/// 1. El cliente hace `GET /api/v1/subagents/logs/ws` (upgrade a WS).
/// 2. El servidor asigna un `sub_id` único y suscribe al GLOBAL_HUB.
/// 3. Cada LogEntry emitido por cualquier sub-agente se serializa a JSON y se envía al cliente.
/// 4. Al cerrar la conexión el suscriptor se elimina limpiamente del hub.
///
/// ## Uso en frontend (JavaScript)
/// ```js
/// const ws = new WebSocket("ws://localhost:8080/api/v1/subagents/logs/ws");
/// ws.onmessage = (e) => {
///   const entry = JSON.parse(e.data);
///   console.log(`[${entry.agent_id}] ${entry.message} (${entry.progress}%)`);
/// };
/// ```
pub async fn logs_ws_handler(
    req: HttpRequest,
    stream: web::Payload,
) -> Result<HttpResponse, Error> {
    // Upgrade HTTP → WebSocket
    let (response, mut session, mut ws_stream) = actix_ws::handle(&req, stream)?;

    // ID único de suscriptor para este cliente
    let sub_id = uuid::Uuid::new_v4().to_string();
    let mut receiver = GLOBAL_HUB.subscribe(sub_id.clone()).await;

    info!("🔌 WS subscriber connected: {}", sub_id);

    // Task que reenvía logs del hub al cliente WebSocket
    let sub_id_clone = sub_id.clone();
    let mut session_clone = session.clone();
    actix_web::rt::spawn(async move {
        loop {
            match receiver.recv().await {
                Ok(entry) => {
                    if let Ok(json) = serde_json::to_string(&entry) {
                        if session_clone.text(json).await.is_err() {
                            break; // cliente desconectado
                        }
                    }
                }
                Err(tokio::sync::broadcast::error::RecvError::Lagged(n)) => {
                    // El cliente quedó atrás — notificamos y continuamos
                    tracing::warn!("WS {} lagged by {} messages", sub_id_clone, n);
                }
                Err(tokio::sync::broadcast::error::RecvError::Closed) => {
                    break; // hub cerrado
                }
            }
        }
        // Limpiar suscriptor del hub
        GLOBAL_HUB.unsubscribe(&sub_id_clone).await;
        let _ = session_clone.close(Some(actix_ws::CloseReason {
                            code: CloseCode::Normal,
                            description: Some("Hub closed".to_string()),
                        })).await;
    });

    // Loop principal: manejar mensajes entrantes del cliente (ping, close, comandos futuros)
    while let Some(msg) = ws_stream.next().await {
        match msg {
            Ok(Message::Text(txt)) => {
                info!("WS {} received: {}", sub_id, txt);
                // Reservado: en el futuro podría soportar comandos como "subscribe:agent_id"
            }
            Ok(Message::Ping(data)) => {
                let _ = session.pong(&data).await;
            }
            Ok(Message::Close(reason)) => {
                let _ = session.close(reason).await;
                break;
            }
            Err(e) => {
                tracing::warn!("WS {} error: {:?}", sub_id, e);
                break;
            }
            _ => {}
        }
    }

    // Limpiar suscriptor si el loop principal termina antes que el spawn
    GLOBAL_HUB.unsubscribe(&sub_id).await;
    info!("🔌 WS subscriber disconnected: {}", sub_id);

    Ok(response)
}
