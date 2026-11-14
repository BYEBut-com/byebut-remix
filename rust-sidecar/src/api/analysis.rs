use actix_multipart::Multipart;
use actix_web::{web, HttpResponse, Scope};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Serialize, Deserialize)]
pub struct FileAnalysisResult {
    pub success: bool,
    pub filename: String,
    pub size_bytes: u64,
    pub file_type: String,
    pub extension: String,
    pub mime_type: Option<String>,
    pub analysis: String,
    pub preview: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageAnalysisResult {
    pub success: bool,
    pub filename: String,
    pub size_bytes: u64,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub format: String,
    pub color_space: String,
    pub analysis: String,
}

/// POST /api/v1/analyze/file - Analyze uploaded file
pub async fn analyze_file_endpoint(payload: Multipart) -> HttpResponse {
    match process_file_upload(payload).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": e
        })),
    }
}

/// POST /api/v1/analyze/image - Analyze uploaded image
pub async fn analyze_image_endpoint(payload: Multipart) -> HttpResponse {
    match process_image_upload(payload).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": e
        })),
    }
}

async fn process_file_upload(mut payload: Multipart) -> Result<FileAnalysisResult, String> {
    while let Some(field) = payload.next().await {
        let field = field.map_err(|e| format!("Field error: {}", e))?;
        let content_disposition = field.content_disposition();
        let filename = content_disposition
            .get_filename()
            .unwrap_or("unknown")
            .to_string();

        let mut bytes = Vec::new();
        let mut field = field;
        while let Some(chunk) = field.next().await {
            let chunk = chunk.map_err(|e| format!("Chunk error: {}", e))?;
            bytes.extend_from_slice(&chunk);
        }

        let size_bytes = bytes.len() as u64;
        let extension = Path::new(&filename)
            .extension()
            .and_then(|ext| ext.to_str())
            .unwrap_or("unknown")
            .to_string();

        let file_type = determine_file_type(&extension);
        let mime_type = infer_mimetype(&extension);
        let preview = if size_bytes < 10000 {
            Some(
                String::from_utf8_lossy(&bytes)
                    .chars()
                    .take(500)
                    .collect::<String>(),
            )
        } else {
            None
        };

        let analysis = format!(
            "Archivo '{}' de {} bytes. Tipo: {}, Extensión: {}. {}",
            filename,
            size_bytes,
            file_type,
            extension,
            if let Some(ref preview) = preview {
                format!("Contenido:\n{}", preview)
            } else {
                "Archivo binario o demasiado grande para previsualización".to_string()
            }
        );

        return Ok(FileAnalysisResult {
            success: true,
            filename,
            size_bytes,
            file_type,
            extension,
            mime_type,
            analysis,
            preview,
        });
    }

    Err("No file uploaded".to_string())
}

async fn process_image_upload(mut payload: Multipart) -> Result<ImageAnalysisResult, String> {
    while let Some(field) = payload.next().await {
        let field = field.map_err(|e| format!("Field error: {}", e))?;
        let content_disposition = field.content_disposition();
        let filename = content_disposition
            .get_filename()
            .unwrap_or("unknown")
            .to_string();

        let mut bytes = Vec::new();
        let mut field = field;
        while let Some(chunk) = field.next().await {
            let chunk = chunk.map_err(|e| format!("Chunk error: {}", e))?;
            bytes.extend_from_slice(&chunk);
        }

        let size_bytes = bytes.len() as u64;
        let extension = Path::new(&filename)
            .extension()
            .and_then(|ext| ext.to_str())
            .unwrap_or("unknown")
            .to_string();

        let format = if extension == "png" {
            "PNG"
        } else if extension == "jpg" || extension == "jpeg" {
            "JPEG"
        } else if extension == "gif" {
            "GIF"
        } else if extension == "webp" {
            "WebP"
        } else {
            "Unknown"
        };

        let analysis = format!(
            "Imagen '{}' de {} bytes. Formato: {}. Análisis básico disponible. Para análisis avanzado de píxeles, metadatos EXIF, y detección de objetos, se requiere integración con módulo de visión.",
            filename, size_bytes, format
        );

        return Ok(ImageAnalysisResult {
            success: true,
            filename,
            size_bytes,
            width: None,
            height: None,
            format: format.to_string(),
            color_space: "sRGB".to_string(),
            analysis,
        });
    }

    Err("No image uploaded".to_string())
}

fn determine_file_type(extension: &str) -> String {
    match extension.to_lowercase().as_str() {
        "rs" => "Rust Source",
        "ts" | "tsx" | "js" | "jsx" => "JavaScript/TypeScript",
        "py" => "Python",
        "json" => "JSON Data",
        "md" => "Markdown",
        "txt" => "Plain Text",
        "html" => "HTML",
        "css" => "CSS Stylesheet",
        "png" | "jpg" | "jpeg" | "gif" | "webp" => "Image",
        "pdf" => "PDF Document",
        "zip" | "tar" | "gz" => "Archive",
        _ => "Unknown",
    }
    .to_string()
}

fn infer_mimetype(extension: &str) -> Option<String> {
    match extension.to_lowercase().as_str() {
        "rs" => Some("text/x-rust".to_string()),
        "ts" => Some("text/typescript".to_string()),
        "tsx" => Some("text/typescript".to_string()),
        "js" => Some("text/javascript".to_string()),
        "jsx" => Some("text/javascript".to_string()),
        "py" => Some("text/x-python".to_string()),
        "json" => Some("application/json".to_string()),
        "md" => Some("text/markdown".to_string()),
        "txt" => Some("text/plain".to_string()),
        "html" => Some("text/html".to_string()),
        "css" => Some("text/css".to_string()),
        "png" => Some("image/png".to_string()),
        "jpg" | "jpeg" => Some("image/jpeg".to_string()),
        "gif" => Some("image/gif".to_string()),
        "webp" => Some("image/webp".to_string()),
        "pdf" => Some("application/pdf".to_string()),
        _ => None,
    }
}

/// Configure analysis routes
pub fn configure_analysis_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/file", web::post().to(analyze_file_endpoint))
        .route("/image", web::post().to(analyze_image_endpoint));
}

/// Analysis routes scope
/// NOTE: mounted inside the parent `/api` scope in main.rs — keep this
/// prefix relative (`/analysis`) so the final path is `/api/analysis/*`,
/// not `/api/api/*`. (The canonical analyze surface is `/api/v1/analyze`,
/// configured separately via `configure_analysis_routes`.)
pub fn analysis_routes() -> Scope {
    web::scope("/analysis").configure(configure_analysis_routes)
}
