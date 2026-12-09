//! Code archive — lectura de código real vía Software Heritage.
//!
//! Software Heritage (archive.softwareheritage.org) archiva TODO el código
//! público de la historia (GitHub, GitLab, forges muertas). Esta API expone
//! a los agentes un " lector de código del mundo": resolver un repo público
//! a su revisión/diretorio canónico, listar árboles y bajar contenido de
//! archivos — sin key, rate limits generosos.
//!
//! Uso natural: RepoInspectorAgent / CodeAnalysisAgent consultan cómo
//! resolvió la industria un problema antes de proponer un patch.
//!
//! Endpoints:
//!   GET /api/v1/code-archive/ping                     — health del upstream
//!   GET /api/v1/code-archive/resolve?url=<repo>       — snapshot → revision/directory sha
//!   GET /api/v1/code-archive/tree?url=<repo>&path=<>  — listar directorio
//!   GET /api/v1/code-archive/file?url=<repo>&path=<>  — contenido de archivo (UTF-8, cap 256KB)
//!
//! Override del upstream: BYEBUT_SWH_API (default https://archive.softwareheritage.org/api/1)

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use serde_json::Value;
use std::sync::OnceLock;
use std::time::Duration;

const MAX_FILE_BYTES: usize = 256 * 1024;

fn client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(25))
            .user_agent("byebut-code-archive/0.1")
            .build()
            .expect("reqwest client")
    })
}

fn swh_base() -> String {
    std::env::var("BYEBUT_SWH_API")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "https://archive.softwareheritage.org/api/1".to_string())
        .trim_end_matches('/')
        .to_string()
}

async fn swh_get(path: &str) -> Result<reqwest::Response, String> {
    let url = format!("{}{}", swh_base(), path);
    let resp = client()
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("swh_request_failed: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("swh_http_{}", resp.status().as_u16()));
    }
    Ok(resp)
}

async fn swh_json(path: &str) -> Result<Value, String> {
    let resp = swh_get(path).await?;
    resp.json::<Value>()
        .await
        .map_err(|e| format!("swh_json_failed: {e}"))
}

/// Normaliza target_url de SWH: puede venir absoluta
/// (https://archive.softwareheritage.org/api/1/revision/...) o relativa
/// (/api/1/revision/...). Devuelve el path usable por swh_json.
fn normalize_swh_path(target_url: &str) -> String {
    if let Some(pos) = target_url.find("/api/1") {
        target_url[pos + 6..].to_string()
    } else {
        target_url.to_string()
    }
}

/// Sigue target_url de SWH hasta encontrar un objeto con `directory` sha
/// (revision) o que sea directamente un directory. Máx 3 hops.
async fn resolve_directory_sha(mut target_url: String) -> Result<(String, String), String> {
    for _ in 0..3 {
        let path = normalize_swh_path(&target_url);
        let obj = swh_json(&path).await?;
        if let Some(dir) = obj.get("directory").and_then(|d| d.as_str()) {
            let id = obj
                .get("id")
                .and_then(|d| d.as_str())
                .unwrap_or("")
                .to_string();
            return Ok((id, dir.to_string()));
        }
        if obj.get("type").and_then(|t| t.as_str()) == Some("directory") {
            let id = obj.get("id").and_then(|d| d.as_str()).unwrap_or("");
            return Ok((String::new(), id.to_string()));
        }
        match obj.get("target_url").and_then(|t| t.as_str()) {
            Some(next) => target_url = next.to_string(),
            None => return Err("swh_unresolvable_target".to_string()),
        }
    }
    Err("swh_too_many_redirects".to_string())
}

/// Resuelve la URL de un origin (https://github.com/owner/repo) al par
/// (revision_sha, directory_sha) del HEAD del snapshot más reciente.
/// Flujo API actual: /origin/{url}/visits/ → snapshot_url → /snapshot/{id}/.
async fn resolve_repo(url: &str) -> Result<(String, String, String), String> {
    let url = url.trim().trim_end_matches('/');
    if url.is_empty() {
        return Err("url_required".to_string());
    }

    // 1) Última visita del origin → snapshot_url.
    let visits = swh_json(&format!("/origin/{}/visits/?per_page=1", url)).await?;
    let snapshot_url = visits
        .as_array()
        .and_then(|a| a.first())
        .and_then(|v| v.get("snapshot_url"))
        .and_then(|u| u.as_str())
        .map(str::to_string)
        .ok_or_else(|| "swh_no_visits".to_string())?;

    // 2) Snapshot → branches.
    let snap_path = normalize_swh_path(&snapshot_url);
    let snap = swh_json(&snap_path).await?;
    let branches = snap
        .get("branches")
        .and_then(|b| b.as_object())
        .ok_or_else(|| "swh_no_snapshot".to_string())?;

    // HEAD primero; si no existe, primer branch disponible.
    let branch = branches
        .get("HEAD")
        .or_else(|| branches.values().next())
        .ok_or_else(|| "swh_no_branches".to_string())?;
    let target_url = branch
        .get("target_url")
        .and_then(|t| t.as_str())
        .ok_or_else(|| "swh_no_target".to_string())?
        .to_string();
    let branch_name = if branches.contains_key("HEAD") {
        "HEAD".to_string()
    } else {
        branches.keys().next().cloned().unwrap_or_default()
    };

    let (revision_sha, dir_sha) = resolve_directory_sha(target_url).await?;
    Ok((revision_sha, dir_sha, branch_name))
}

#[derive(Deserialize)]
struct UrlQuery {
    url: String,
    #[serde(default)]
    path: String,
}

async fn ping() -> impl Responder {
    match swh_json("/ping").await {
        Ok(v) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "upstream": swh_base(),
            "pong": v.get("pong").cloned().unwrap_or(Value::Null),
        })),
        Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
            "status": "error", "error": e,
        })),
    }
}

async fn resolve(q: web::Query<UrlQuery>) -> impl Responder {
    match resolve_repo(&q.url).await {
        Ok((revision_sha, dir_sha, branch)) => HttpResponse::Ok().json(serde_json::json!({
            "origin_url": q.url.trim().trim_end_matches('/'),
            "branch": branch,
            "revision_sha": revision_sha,
            "directory_sha": dir_sha,
        })),
        Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
            "status": "error", "error": e, "origin_url": q.url,
        })),
    }
}

async fn list_directory(dir_sha: &str) -> Result<Vec<Value>, String> {
    let entries = swh_json(&format!("/directory/{}/", dir_sha)).await?;
    Ok(entries.as_array().cloned().unwrap_or_default())
}

/// Walk de path relativo dentro del árbol: "src/api/mod.rs" → entry.
/// Devuelve (nombre, tipo, target_url_o_sha). Prefiere `target_url` del
/// entry (SWH exige el SWHID completo p.ej. content/sha1_git:<sha>);
/// si falta, cae al `target` pelado.
async fn lookup_path(root_dir: &str, rel_path: &str) -> Result<(String, String, String), String> {
    let mut dir_sha = root_dir.to_string();
    let segments: Vec<&str> = rel_path
        .split('/')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty() && *s != ".")
        .collect();
    if segments.is_empty() {
        return Ok((".".to_string(), "directory".to_string(), dir_sha));
    }
    for (i, seg) in segments.iter().enumerate() {
        let entries = list_directory(&dir_sha).await?;
        let entry = entries
            .iter()
            .find(|e| e.get("name").and_then(|n| n.as_str()) == Some(*seg))
            .ok_or_else(|| format!("path_not_found: {seg}"))?;
        let etype = entry
            .get("type")
            .and_then(|t| t.as_str())
            .unwrap_or("")
            .to_string();
        let target = entry
            .get("target_url")
            .and_then(|t| t.as_str())
            .or_else(|| entry.get("target").and_then(|t| t.as_str()))
            .unwrap_or("")
            .to_string();
        if i == segments.len() - 1 {
            return Ok((seg.to_string(), etype, target));
        }
        if etype != "dir" && etype != "directory" {
            return Err(format!("not_a_directory: {seg}"));
        }
        // Para seguir bajando necesitamos el sha del dir, no la URL.
        dir_sha = entry
            .get("target")
            .and_then(|t| t.as_str())
            .unwrap_or("")
            .to_string();
    }
    unreachable!()
}

async fn tree(q: web::Query<UrlQuery>) -> impl Responder {
    let result = async {
        let (_, root_dir, _) = resolve_repo(&q.url).await?;
        // path vacío → raíz; si no, walk hasta el subdirectorio pedido.
        let dir_sha = if q.path.trim().is_empty() || q.path.trim() == "." {
            root_dir
        } else {
            let (_, etype, target) = lookup_path(&root_dir, &q.path).await?;
            if etype != "dir" && etype != "directory" {
                return Err(format!("not_a_directory: {} ({})", q.path, etype));
            }
            // target puede ser URL o sha — para /directory/ necesitamos sha.
            if target.contains("://") || target.starts_with('/') {
                // target_url de dir: /directory/<sha>/ → extraer sha.
                target
                    .rsplit('/')
                    .nth(1)
                    .map(str::to_string)
                    .ok_or("bad_dir_target")?
            } else {
                target
            }
        };
        let entries = list_directory(&dir_sha).await?;
        let mut out = Vec::new();
        for e in entries {
            out.push(serde_json::json!({
                "name": e.get("name"),
                "type": e.get("type"),
                "target": e.get("target"),
            }));
        }
        Ok::<Vec<Value>, String>(out)
    }
    .await;
    match result {
        Ok(entries) => HttpResponse::Ok().json(serde_json::json!({
            "origin_url": q.url.trim().trim_end_matches('/'),
            "path": q.path,
            "entries": entries,
        })),
        Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
            "status": "error", "error": e,
        })),
    }
}

async fn file(q: web::Query<UrlQuery>) -> impl Responder {
    if q.path.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "path_required",
        }));
    }
    let result = async {
        let (_, root_dir, _) = resolve_repo(&q.url).await?;
        let (name, etype, target) = lookup_path(&root_dir, &q.path).await?;
        if etype != "file" && etype != "content" {
            return Err(format!("not_a_file: {} ({})", name, etype));
        }
        // target puede ser target_url absoluta (/content/sha1_git:<sha>/)
        // o sha pelado — el endpoint /raw/ exige el SWHID completo.
        let content_path = if target.contains("/content/") {
            format!("{}/raw/", normalize_swh_path(&target).trim_end_matches('/'))
        } else {
            format!("/content/sha1_git:{}/raw/", target)
        };
        let resp = swh_get(&content_path).await?;
        let bytes = resp
            .bytes()
            .await
            .map_err(|e| format!("swh_read_failed: {e}"))?;
        let truncated = bytes.len() > MAX_FILE_BYTES;
        let slice = &bytes[..bytes.len().min(MAX_FILE_BYTES)];
        let content = String::from_utf8_lossy(slice).to_string();
        Ok::<(String, bool, String), String>((content, truncated, target))
    }
    .await;
    match result {
        Ok((content, truncated, sha)) => HttpResponse::Ok().json(serde_json::json!({
            "origin_url": q.url.trim().trim_end_matches('/'),
            "path": q.path,
            "content_sha": sha,
            "size_capped": MAX_FILE_BYTES,
            "truncated": truncated,
            "content": content,
        })),
        Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
            "status": "error", "error": e,
        })),
    }
}

pub fn configure_code_archive(cfg: &mut web::ServiceConfig) {
    cfg.route("/api/v1/code-archive/ping", web::get().to(ping))
        .route("/api/v1/code-archive/resolve", web::get().to(resolve))
        .route("/api/v1/code-archive/tree", web::get().to(tree))
        .route("/api/v1/code-archive/file", web::get().to(file));
}
