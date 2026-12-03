//! Studio Generators API — expone los generadores de scaffolding de
//! `modules/` que existían declarados pero sin consumidor (WIRE_IT,
//! 2026-11-18): ByeBut Studio puede pedir Dockerfiles, pipelines CI/CD
//! y configs de logging/observabilidad generados de forma determinista.
//!
//! Rutas bajo `/api/v1/studio`:
//!   POST /cicd      {CICDConfig}    → workflow CI/CD (github/gitlab/railway)
//!   POST /docker    {DockerConfig}  → Dockerfile + docker-compose
//!   POST /logging   {LoggingConfig} → logger/metrics/sentry config
//!   POST /git-hook/install    {config, repo_path}   → instala pre-push hook
//!   POST /git-hook/uninstall  {config, repo_path}   → remueve el hook
//!
//! Los tres generadores son funciones puras (config → output) — sin
//! estado. git_hook sí tiene efecto lateral acotado a `repo_path`
//! (escribe/borra `.git/hooks/pre-push`).

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;

use crate::modules::cicd_generator::{generate_cicd_config, CICDConfig};
use crate::modules::docker_generator::{generate_docker_config, DockerConfig};
use crate::modules::git_hook::{GitHook, GitHookConfig};
use crate::modules::logging_generator::{generate_logging_config, LoggingConfig};

/// POST /api/v1/studio/cicd
pub async fn generate_cicd(req: web::Json<CICDConfig>) -> impl Responder {
    let output = generate_cicd_config(&req);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "generated",
        "generator": "cicd",
        "platform": req.platform,
        "app_type": req.app_type,
        "output": output,
    }))
}

/// POST /api/v1/studio/docker
pub async fn generate_docker(req: web::Json<DockerConfig>) -> impl Responder {
    let output = generate_docker_config(&req);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "generated",
        "generator": "docker",
        "app_type": req.app_type,
        "output": output,
    }))
}

/// POST /api/v1/studio/logging
pub async fn generate_logging(req: web::Json<LoggingConfig>) -> impl Responder {
    let output = generate_logging_config(&req);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "generated",
        "generator": "logging",
        "app_name": req.app_name,
        "output": output,
    }))
}

#[derive(Debug, Deserialize)]
pub struct GitHookRequest {
    pub config: GitHookConfig,
    pub repo_path: String,
}

/// POST /api/v1/studio/git-hook/install
pub async fn install_git_hook(req: web::Json<GitHookRequest>) -> impl Responder {
    let hook = GitHook::new(req.config.clone());
    match hook.install_hook(&req.repo_path) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "status": "installed",
            "repo_path": req.repo_path,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "GIT_HOOK_INSTALL_FAILED",
            "details": e,
        })),
    }
}

/// POST /api/v1/studio/git-hook/uninstall
pub async fn uninstall_git_hook(req: web::Json<GitHookRequest>) -> impl Responder {
    let hook = GitHook::new(req.config.clone());
    match hook.uninstall_hook(&req.repo_path) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "status": "uninstalled",
            "repo_path": req.repo_path,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "GIT_HOOK_UNINSTALL_FAILED",
            "details": e,
        })),
    }
}

/// Registra las rutas en la raíz del scope donde se monta.
/// En `main.rs` se monta como `web::scope("/v1/studio")` dentro de
/// `scope("/api")` → path canónico `/api/v1/studio/*`.
pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.route("/cicd", web::post().to(generate_cicd))
        .route("/docker", web::post().to(generate_docker))
        .route("/logging", web::post().to(generate_logging))
        .route("/git-hook/install", web::post().to(install_git_hook))
        .route("/git-hook/uninstall", web::post().to(uninstall_git_hook));
}
