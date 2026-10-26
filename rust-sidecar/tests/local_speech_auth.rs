use actix_web::{test as actix_test, web, App};
use byebut_sidecar::api::{speech, voice_pipeline};

#[actix_web::test]
async fn speech_generation_and_conversation_reject_non_loopback_peers() {
    let app = actix_test::init_service(
        App::new().service(
            web::scope("/api/v1/speech")
                .configure(speech::configure_speech_routes)
                .configure(voice_pipeline::configure_voice_pipeline_routes),
        ),
    )
    .await;

    for uri in [
        "/api/v1/speech/synthesize",
        "/api/v1/speech/speech-to-speech",
    ] {
        let response = actix_test::call_service(
            &app,
            actix_test::TestRequest::post()
                .uri(uri)
                .peer_addr(std::net::SocketAddr::from(([192, 0, 2, 1], 1234)))
                .set_json(serde_json::json!({
                    "text": "hello",
                    "samples": [],
                    "sample_rate": 16000,
                    "channels": 1
                }))
                .to_request(),
        )
        .await;
        assert_eq!(
            response.status(),
            actix_web::http::StatusCode::FORBIDDEN,
            "{uri}"
        );
    }
}

#[actix_web::test]
async fn voice_pipeline_rejects_invalid_local_audio_before_model_access() {
    let app = actix_test::init_service(
        App::new().configure(voice_pipeline::configure_voice_pipeline_routes),
    )
    .await;
    let response = actix_test::call_service(
        &app,
        actix_test::TestRequest::post()
            .uri("/speech-to-speech")
            .peer_addr(std::net::SocketAddr::from(([127, 0, 0, 1], 1234)))
            .set_json(serde_json::json!({
                "samples": [],
                "sample_rate": 16000,
                "channels": 1
            }))
            .to_request(),
    )
    .await;
    assert_eq!(response.status(), actix_web::http::StatusCode::BAD_REQUEST);
}
