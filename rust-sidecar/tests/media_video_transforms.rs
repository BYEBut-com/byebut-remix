use actix_web::{test as actix_test, App};
use base64::Engine;
use byebut_sidecar::api::neural_media::{self, ExtendVideoRequest, ImageToVideoRequest};
use byebut_sidecar::modules::media_generation::video_generator::{
    validate_extension_seconds, validate_image_to_video_options, validate_transform_input_size,
    ImageToVideoOptions,
};
use image::{ImageBuffer, ImageOutputFormat, Rgb};
use std::io::{Cursor, Write};
use std::process::{Command, Stdio};

fn small_png() -> Vec<u8> {
    let image = ImageBuffer::from_pixel(64, 64, Rgb([40u8, 120, 220]));
    let mut bytes = Cursor::new(Vec::new());
    image
        .write_to(&mut bytes, ImageOutputFormat::Png)
        .expect("encode test image");
    bytes.into_inner()
}

fn mp4_duration_seconds(bytes: &[u8]) -> Option<f64> {
    let mut child = Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            "-i",
            "pipe:0",
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    child.stdin.take()?.write_all(bytes).ok()?;
    let output = child.wait_with_output().ok()?;
    if !output.status.success() {
        return None;
    }
    String::from_utf8(output.stdout).ok()?.trim().parse().ok()
}

#[test]
fn validates_transform_limits() {
    assert!(validate_image_to_video_options(ImageToVideoOptions {
        duration_seconds: 5,
        fps: 24,
        width: 1280,
        height: 720,
    })
    .is_ok());
    assert!(validate_image_to_video_options(ImageToVideoOptions {
        duration_seconds: 6,
        fps: 24,
        width: 1280,
        height: 720,
    })
    .is_err());
    assert!(validate_image_to_video_options(ImageToVideoOptions {
        duration_seconds: 1,
        fps: 7,
        width: 1280,
        height: 720,
    })
    .is_err());
    assert!(validate_image_to_video_options(ImageToVideoOptions {
        duration_seconds: 1,
        fps: 8,
        width: 1281,
        height: 720,
    })
    .is_err());
    assert!(validate_extension_seconds(1).is_ok());
    assert!(validate_extension_seconds(5).is_ok());
    assert!(validate_extension_seconds(0).is_err());
    assert!(validate_extension_seconds(6).is_err());
    assert!(validate_transform_input_size(0, "video").is_err());
    assert!(validate_transform_input_size(8 * 1024 * 1024 + 1, "video").is_err());
}

#[actix_web::test]
async fn endpoints_reject_invalid_base64_and_out_of_range_parameters() {
    let app = actix_test::init_service(App::new().configure(neural_media::configure)).await;

    let image_response = actix_test::call_service(
        &app,
        actix_test::TestRequest::post()
            .uri("/api/v1/media/image-to-video")
            .set_json(ImageToVideoRequest {
                image_base64: "not base64".to_string(),
                duration_seconds: 1,
                fps: 8,
                width: 320,
                height: 240,
            })
            .to_request(),
    )
    .await;
    assert_eq!(
        image_response.status(),
        actix_web::http::StatusCode::BAD_REQUEST
    );

    let invalid_options = actix_test::call_service(
        &app,
        actix_test::TestRequest::post()
            .uri("/api/v1/media/image-to-video")
            .set_json(ImageToVideoRequest {
                image_base64: String::new(),
                duration_seconds: 6,
                fps: 8,
                width: 320,
                height: 240,
            })
            .to_request(),
    )
    .await;
    assert_eq!(
        invalid_options.status(),
        actix_web::http::StatusCode::BAD_REQUEST
    );

    let video_response = actix_test::call_service(
        &app,
        actix_test::TestRequest::post()
            .uri("/api/v1/media/extend-video")
            .set_json(ExtendVideoRequest {
                video_base64: "%%".to_string(),
                extension_seconds: 1,
            })
            .to_request(),
    )
    .await;
    assert_eq!(
        video_response.status(),
        actix_web::http::StatusCode::BAD_REQUEST
    );
}

#[actix_web::test]
async fn chat_edit_rejects_non_loopback_peers() {
    let app = actix_test::init_service(App::new().configure(neural_media::configure)).await;
    let response = actix_test::call_service(
        &app,
        actix_test::TestRequest::post()
            .uri("/api/v1/media/edit/chat")
            .peer_addr(std::net::SocketAddr::from(([192, 0, 2, 1], 1234)))
            .set_json(serde_json::json!({
                "user_instruction": "Prioriza colores cálidos",
                "base_image": "aGVsbG8=",
                "style_references": ["d29ybGQ="]
            }))
            .to_request(),
    )
    .await;
    assert_eq!(response.status(), actix_web::http::StatusCode::FORBIDDEN);
}

#[actix_web::test]
async fn api_generates_and_extends_a_real_mp4() {
    let app = actix_test::init_service(App::new().configure(neural_media::configure)).await;
    let image_request = ImageToVideoRequest {
        image_base64: base64::engine::general_purpose::STANDARD.encode(small_png()),
        duration_seconds: 1,
        fps: 8,
        width: 320,
        height: 240,
    };
    let generated_response: serde_json::Value = actix_test::call_and_read_body_json(
        &app,
        actix_test::TestRequest::post()
            .uri("/api/v1/media/image-to-video")
            .set_json(image_request)
            .to_request(),
    )
    .await;
    assert_eq!(
        generated_response["operation"], "image-to-video",
        "image-to-video API contract"
    );
    assert_eq!(generated_response["method"], "deterministic-ffmpeg-zoompan");
    assert_eq!(generated_response["requested_seconds"], 1);
    let generated_bytes = base64::engine::general_purpose::STANDARD
        .decode(
            generated_response["video_base64"]
                .as_str()
                .expect("image-to-video API should return base64"),
        )
        .expect("image-to-video response should be valid base64");
    assert_eq!(&generated_bytes[4..8], b"ftyp");

    let input_duration =
        mp4_duration_seconds(&generated_bytes).expect("ffprobe should read generated MP4");
    assert!((0.8..=1.2).contains(&input_duration), "{input_duration}");

    let extend_request = ExtendVideoRequest {
        video_base64: base64::engine::general_purpose::STANDARD.encode(generated_bytes),
        extension_seconds: 1,
    };
    let extended_response: serde_json::Value = actix_test::call_and_read_body_json(
        &app,
        actix_test::TestRequest::post()
            .uri("/api/v1/media/extend-video")
            .set_json(extend_request)
            .to_request(),
    )
    .await;
    assert_eq!(extended_response["operation"], "extend-video");
    assert_eq!(extended_response["method"], "ffmpeg-tpad-clone-last-frame");
    assert_eq!(extended_response["requested_seconds"], 1);
    let extended_bytes = base64::engine::general_purpose::STANDARD
        .decode(
            extended_response["video_base64"]
                .as_str()
                .expect("extend-video API should return base64"),
        )
        .expect("extend-video response should be valid base64");
    assert_eq!(&extended_bytes[4..8], b"ftyp");
    let extended_duration =
        mp4_duration_seconds(&extended_bytes).expect("ffprobe should read extended MP4");
    assert!(
        extended_duration >= input_duration + 0.8,
        "input: {input_duration}, output: {extended_duration}"
    );
}
