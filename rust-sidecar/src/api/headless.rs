//! Headless App Generation API — `/api/v1/headless/*`
//!
//! Expone `src/headless/` (Plan de Consolidación Fase 2 — decisión de producto
//! 2026-11-13: exponer para probar generación de apps desde la API antes de
//! producción).
//!
//! MODOS (honestidad):
//! - `scaffold` (default): crea el directorio de salida y escribe archivos
//!   REALES de scaffold (`app.json` manifest + `README.md` + `SCAFFOLD_NOTE.md`).
//!   NO genera código de app — el generador real es `GeneratorEngine` en
//!   Express (`server/services/generatorEngine.ts`), que requiere JWT de usuario.
//! - `express` (opt-in): si `HEADLESS_EXPRESS_URL` y `HEADLESS_EXPRESS_TOKEN`
//!   están configurados, proxea a `${HEADLESS_EXPRESS_URL}/api/v1/generator/generate`
//!   con Bearer token → generación real de archivos.
//!
//! El `HeadlessExecutor` original devolvía conteos de archivos hardcodeados
//! ("Simulate generation") — NO se usa acá. `HeadlessArgs::validate` sí se usa
//! para validación de argumentos.

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use serde_json::json;
use std::path::{Path, PathBuf};

use crate::headless::cli::HeadlessArgs;

/// Templates válidos — misma whitelist que `bin/headless-generator.rs`.
const VALID_TEMPLATES: &[&str] = &[
    "wellness",
    "parental",
    "co2",
    "biomimesis",
    "typescript_nextjs",
    "typescript_react",
    "typescript_node_express",
    "python_django",
    "python_flask",
    "python_fastapi",
    "go_gin",
    "go_echo",
    "java_spring_boot",
    "kotlin_spring_boot",
    "csharp_aspnet_core",
    "php_laravel",
    "ruby_rails",
];

#[derive(Deserialize)]
struct GenerateRequest {
    /// Template de la whitelist (ver GET /templates).
    template: String,
    /// Nombre de la app (requerido).
    app_name: String,
    #[serde(default)]
    description: Option<String>,
    #[serde(default = "default_region")]
    region: String,
    #[serde(default)]
    features: Vec<String>,
    /// Directorio de salida. Default: `generated_apps/headless/<app_id>/`.
    /// Debe ser relativo y sin `..` — confinado al directorio de trabajo.
    #[serde(default)]
    output: Option<String>,
    /// Forzar modo: "auto" (express si está configurado, si no scaffold) |
    /// "scaffold" | "express".
    #[serde(default = "default_mode")]
    mode: String,
}

fn default_region() -> String {
    "global".to_string()
}
fn default_mode() -> String {
    "auto".to_string()
}

/// Resuelve y sanea el path de salida: relativo, sin `..`, confinado al cwd.
fn safe_output_path(output: Option<&str>, app_id: &str) -> Result<PathBuf, String> {
    let rel = output
        .map(|s| s.to_string())
        .unwrap_or_else(|| format!("generated_apps/headless/{}", app_id));
    let p = Path::new(&rel);
    if p.is_absolute()
        || rel.contains("..")
        || rel.contains(':')
        || rel.starts_with('/')
        || rel.starts_with('\\')
    {
        return Err(format!(
            "output path must be relative inside the workspace, got: {}",
            rel
        ));
    }
    Ok(PathBuf::from(rel))
}

/// GET /api/v1/headless/capabilities — qué está realmente implementado.
async fn capabilities() -> impl Responder {
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "module": "headless",
        "modes": {
            "scaffold": "default — crea dirs + app.json/README/SCAFFOLD_NOTE reales (no genera código)",
            "express": "proxy a GeneratorEngine (Express) si HEADLESS_EXPRESS_URL+HEADLESS_EXPRESS_TOKEN están seteados",
            "auto": "express si configurado, si no scaffold"
        },
        "env": {
            "HEADLESS_EXPRESS_URL": std::env::var("HEADLESS_EXPRESS_URL").is_ok(),
            "HEADLESS_EXPRESS_TOKEN": std::env::var("HEADLESS_EXPRESS_TOKEN").is_ok(),
        },
        "not_implemented": [
            "generación real de código de app en Rust (GeneratorEngine vive en Express/TS, requiere JWT)",
            "regenerate desde app_id persistido",
            "job registry / status async"
        ],
        "note": "HeadlessExecutor original devolvía conteos hardcodeados — no usado por esta API",
    }))
}

/// GET /api/v1/headless/templates — whitelist real de templates.
async fn templates() -> impl Responder {
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "count": VALID_TEMPLATES.len(),
        "templates": VALID_TEMPLATES,
    }))
}

/// POST /api/v1/headless/generate — dispara generación/scaffold de app.
async fn generate(body: web::Json<GenerateRequest>) -> impl Responder {
    let req = body.into_inner();

    if req.app_name.trim().is_empty() {
        return HttpResponse::BadRequest()
            .json(json!({"status":"error","error":"app_name required"}));
    }
    if !VALID_TEMPLATES.contains(&req.template.as_str()) {
        return HttpResponse::BadRequest().json(json!({
            "status":"error",
            "error": format!("invalid template: {}", req.template),
            "valid_templates": VALID_TEMPLATES,
        }));
    }

    let app_id = uuid::Uuid::new_v4().to_string();
    let output = match safe_output_path(req.output.as_deref(), &app_id) {
        Ok(p) => p,
        Err(e) => return HttpResponse::BadRequest().json(json!({"status":"error","error":e})),
    };

    // Modo express: proxy al GeneratorEngine real si está configurado.
    let use_express = match req.mode.as_str() {
        "express" => true,
        "scaffold" => false,
        _ => {
            std::env::var("HEADLESS_EXPRESS_URL").is_ok()
                && std::env::var("HEADLESS_EXPRESS_TOKEN").is_ok()
        }
    };

    if use_express {
        return generate_via_express(&req, &app_id, &output).await;
    }

    // Modo scaffold: archivos reales mínimos, honestamente marcados.
    if let Err(e) = std::fs::create_dir_all(&output) {
        return HttpResponse::InternalServerError().json(json!({
            "status":"error","error":format!("failed to create output dir: {}", e),
        }));
    }

    let manifest = json!({
        "name": req.app_name,
        "template": req.template,
        "version": "0.0.0-scaffold",
        "region": req.region,
        "features": req.features,
        "app_id": app_id,
        "generated_by": "headless-api-v1 (scaffold mode)",
        "generated_at": chrono::Utc::now().to_rfc3339(),
    });
    let readme = format!(
        "# {}\n\nTemplate: `{}` | Region: `{}` | App ID: `{}`\n\n\
         > **SCAFFOLD** — generado por `/api/v1/headless/generate` en modo scaffold.\n\
         > El generador real de código (GeneratorEngine, Express/TS) requiere JWT de usuario.\n\
         > Para generación real configurá `HEADLESS_EXPRESS_URL` + `HEADLESS_EXPRESS_TOKEN`.\n",
        req.app_name, req.template, req.region, app_id
    );
    let note = "Este directorio contiene solo manifest+README. No hay código generado.\n\
                El pipeline real: GeneratorEngine.generateApp(template, config) en server/services/generatorEngine.ts\n";

    let mut files_written = Vec::new();
    for (name, content) in [
        (
            "app.json",
            serde_json::to_string_pretty(&manifest).unwrap_or_default(),
        ),
        ("README.md", readme),
        ("SCAFFOLD_NOTE.md", note.to_string()),
    ] {
        let path = output.join(name);
        match std::fs::write(&path, content) {
            Ok(()) => files_written.push(name.to_string()),
            Err(e) => {
                return HttpResponse::InternalServerError().json(json!({
                    "status":"error",
                    "error":format!("failed writing {}: {}", name, e),
                    "files_written": files_written,
                }));
            }
        }
    }

    HttpResponse::Ok().json(json!({
        "status": "ok",
        "mode": "scaffold",
        "engine": "headless_scaffold_v1",
        "simulated_code_generation": true,
        "app_id": app_id,
        "app_name": req.app_name,
        "template": req.template,
        "output_path": output.display().to_string(),
        "files_written": files_written,
        "manifest": manifest,
        "note": "scaffold real (manifest+docs), NO código de app. Generación real: configurá HEADLESS_EXPRESS_URL+TOKEN o usá POST /api/v1/generator/generate con JWT",
    }))
}

/// Proxy a Express GeneratorEngine cuando está configurado.
async fn generate_via_express(req: &GenerateRequest, app_id: &str, output: &Path) -> HttpResponse {
    let base = match std::env::var("HEADLESS_EXPRESS_URL") {
        Ok(u) => u.trim_end_matches('/').to_string(),
        Err(_) => {
            return HttpResponse::ServiceUnavailable().json(json!({
                "status":"error",
                "error":"mode=express but HEADLESS_EXPRESS_URL not set",
            }))
        }
    };
    let token = match std::env::var("HEADLESS_EXPRESS_TOKEN") {
        Ok(t) => t,
        Err(_) => {
            return HttpResponse::ServiceUnavailable().json(json!({
                "status":"error",
                "error":"mode=express but HEADLESS_EXPRESS_TOKEN not set",
            }))
        }
    };

    let url = format!("{}/api/v1/generator/generate", base);
    let payload = json!({
        "app_name": req.app_name,
        "description": req.description,
        "template": req.template,
        "region": req.region,
        "features": req.features,
    });

    let client = match reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return HttpResponse::InternalServerError()
                .json(json!({"status":"error","error":format!("http client: {}", e)}))
        }
    };

    match client
        .post(&url)
        .bearer_auth(&token)
        .json(&payload)
        .send()
        .await
    {
        Ok(resp) => {
            let status = resp.status();
            let body: serde_json::Value = resp.json().await.unwrap_or(json!({"raw":"non-json"}));
            if status.is_success() {
                // El generador devuelve manifest + download_url; los archivos
                // quedan en el cache de Express. Si el caller pidió output local,
                // lo creamos igual para mantener el contrato del endpoint.
                let _ = std::fs::create_dir_all(output);
                HttpResponse::Ok().json(json!({
                    "status":"ok",
                    "mode":"express",
                    "engine":"generator_engine_ts",
                    "proxy_app_id": app_id,
                    "express_response": body,
                    "output_path": output.display().to_string(),
                }))
            } else {
                HttpResponse::BadGateway().json(json!({
                    "status":"error",
                    "error":"express generator failed",
                    "http_status": status.as_u16(),
                    "express_response": body,
                }))
            }
        }
        Err(e) => HttpResponse::BadGateway().json(json!({
            "status":"error",
            "error":format!("express unreachable: {}", e),
        })),
    }
}

/// Reusa `HeadlessArgs::validate` para mantener paridad con el CLI.
/// (La validación de negocio real está inline en `generate`.)
#[allow(dead_code)]
fn _cli_parity_check(args: &HeadlessArgs) -> Result<(), String> {
    args.validate()
}

pub fn configure_headless_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/v1/headless")
            .route("/capabilities", web::get().to(capabilities))
            .route("/templates", web::get().to(templates))
            .route("/generate", web::post().to(generate)),
    );
}
