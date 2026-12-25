// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - WebSocket Tunnel (La Aduana para WS)
//
// Los upgrades `Upgrade: websocket` no pueden pasar por el proxy HTTP
// (reqwest no entiende 101). Este módulo hace terminação L7: actix-ws
// acepta el handshake del cliente y tokio-tungstenite abre el upstream
// contra Express (:3102), que a su vez proxea a rust-ws-server :8085
//! con `wsSecurity` escaneando cada frame — la cobertura de la Aduana
//! se mantiene porque el escaneo vive en la capa Express.

use crate::proxy::ProxyState;
use actix_web::{web, HttpRequest, HttpResponse};
use futures_util::{SinkExt, StreamExt};
use std::sync::Arc;

/// Path upstream en Express: `/rust-ws/*` ya es el prefijo del proxy
/// rustWsProxy; paths pelados (`/ws`, `/landing/ws`) se mapean al mismo
/// prefijo para que un repunte de ws.byebut.com → :4042 también quede
/// cubierto.
fn upstream_ws_url(state: &ProxyState, req: &HttpRequest) -> Option<String> {
    let upstream = state.config.upstreams.get("express-backend")?;
    if !upstream.enabled {
        return None;
    }
    let base = upstream
        .url
        .replace("http://", "ws://")
        .replace("https://", "wss://")
        .trim_end_matches('/')
        .to_string();
    let path = req.path();
    let mapped = if path.starts_with("/rust-ws") {
        path.to_string()
    } else {
        format!("/rust-ws{}", path)
    };
    Some(match req.uri().query() {
        Some(q) => format!("{}{}?{}", base, mapped, q),
        None => format!("{}{}", base, mapped),
    })
}

/// Detecta un upgrade WebSocket entrante.
pub(crate) fn is_ws_upgrade(req: &HttpRequest) -> bool {
    req.method() == actix_web::http::Method::GET
        && req
            .headers()
            .get("upgrade")
            .and_then(|v| v.to_str().ok())
            .map(|v| v.eq_ignore_ascii_case("websocket"))
            .unwrap_or(false)
}

/// Handler para upgrades WS: conecta upstream primero (si falla → 502
/// limpio antes del handshake), después acepta el cliente y puentea
/// mensajes en ambos sentidos hasta que cualquiera cierre.
pub async fn ws_tunnel_handler(
    req: HttpRequest,
    payload: web::Payload,
    state: web::Data<Arc<ProxyState>>,
) -> HttpResponse {
    let path = req.path().to_string();
    let request_id = uuid::Uuid::new_v4().to_string();

    let Some(upstream_url) = upstream_ws_url(&state, &req) else {
        return HttpResponse::BadGateway().json(serde_json::json!({
            "error": "GATEWAY_UPSTREAM_UNAVAILABLE",
            "upstream": "express-backend",
        }));
    };

    // Upstream primero: si Express no acepta, respondemos 502 sin haber
    // hecho handshake con el cliente.
    let upstream = match tokio_tungstenite::connect_async(&upstream_url).await {
        Ok((ws, _resp)) => ws,
        Err(e) => {
            tracing::warn!(path = %path, "[ADUANA][WS] upstream connect falló: {}", e);
            return HttpResponse::BadGateway().json(serde_json::json!({
                "error": "GATEWAY_WS_UPSTREAM_ERROR",
                "upstream": "express-backend",
                "detail": e.to_string(),
            }));
        }
    };

    let (response, session, msg_stream) = match actix_ws::handle(&req, payload) {
        Ok(t) => t,
        Err(e) => {
            tracing::warn!(path = %path, "[ADUANA][WS] handshake falló: {}", e);
            return HttpResponse::BadRequest().finish();
        }
    };

    // Observación: el connect WS también es tráfico de la Aduana.
    state.record_observation(
        crate::proxy::RouteObservation {
            method: "WS".to_string(),
            path: path.clone(),
            upstream_target: format!("ws-tunnel:{}", upstream_url),
            status_code: 101,
            latency_ms: 0,
            timestamp: chrono::Utc::now().to_rfc3339(),
            request_id,
            security_findings: 0,
        },
        &[],
    );

    let mut msg_stream = msg_stream.aggregate_continuations();
    let (mut up_sink, mut up_stream) = upstream.split();
    // session.close() consume el Session — Option para cerrarlo una vez.
    let mut session = Some(session);

    // spawn_local: MessageStream (payload actix) es !Send — actix-rt
    // corre todo dentro de un LocalSet por worker, así que esto es seguro.
    tokio::task::spawn_local(async move {
        loop {
            tokio::select! {
                // cliente → upstream
                msg = msg_stream.next() => {
                    match msg {
                        Some(Ok(actix_ws::AggregatedMessage::Text(t))) => {
                            if up_sink.send(tokio_tungstenite::tungstenite::Message::Text(t.to_string().into())).await.is_err() { break; }
                        }
                        Some(Ok(actix_ws::AggregatedMessage::Binary(b))) => {
                            if up_sink.send(tokio_tungstenite::tungstenite::Message::Binary(b.to_vec())).await.is_err() { break; }
                        }
                        Some(Ok(actix_ws::AggregatedMessage::Ping(p))) => {
                            if up_sink.send(tokio_tungstenite::tungstenite::Message::Ping(p.to_vec())).await.is_err() { break; }
                        }
                        Some(Ok(actix_ws::AggregatedMessage::Pong(p))) => {
                            if up_sink.send(tokio_tungstenite::tungstenite::Message::Pong(p.to_vec())).await.is_err() { break; }
                        }
                        Some(Ok(actix_ws::AggregatedMessage::Close(reason))) => {
                            let _ = up_sink.send(tokio_tungstenite::tungstenite::Message::Close(
                                reason.map(|r| tokio_tungstenite::tungstenite::protocol::CloseFrame {
                                    code: tokio_tungstenite::tungstenite::protocol::frame::coding::CloseCode::from(
                                        u16::from(r.code),
                                    ),
                                    reason: r.description.unwrap_or_default().into(),
                                }),
                            )).await;
                            break;
                        }
                        Some(Err(_)) | None => break,
                    }
                }
                // upstream → cliente
                msg = up_stream.next() => {
                    use tokio_tungstenite::tungstenite::Message as TMsg;
                    match msg {
                        Some(Ok(TMsg::Text(t))) => {
                            if session.as_mut().unwrap().text(t.as_str()).await.is_err() { break; }
                        }
                        Some(Ok(TMsg::Binary(b))) => {
                            if session.as_mut().unwrap().binary(b).await.is_err() { break; }
                        }
                        Some(Ok(TMsg::Ping(p))) => {
                            if session.as_mut().unwrap().ping(&p).await.is_err() { break; }
                        }
                        Some(Ok(TMsg::Pong(p))) => {
                            if session.as_mut().unwrap().pong(&p).await.is_err() { break; }
                        }
                        Some(Ok(TMsg::Close(frame))) => {
                            if let Some(s) = session.take() {
                                let _ = s.close(frame.map(|f| actix_ws::CloseReason {
                                    code: actix_ws::CloseCode::from(u16::from(f.code)),
                                    description: Some(f.reason.to_string()),
                                })).await;
                            }
                            break;
                        }
                        Some(Ok(TMsg::Frame(_))) | Some(Err(_)) | None => break,
                    }
                }
            }
        }
        if let Some(s) = session.take() {
            let _ = s.close(None).await;
        }
        let _ = up_sink.close().await;
    });

    response
}
