//! Registry de modelos — discovery de .gguf desde los manifests/blobs de
//! Ollama (~/.ollama/models) + directorio extra de .gguf sueltos.
//!
//! Estructura Ollama: manifests/<registry>/<namespace>/<model>/<tag> es un
//! JSON OCI cuyo layer `application/vnd.ollama.image.model` apunta al blob
//! `blobs/sha256-<hex>` que ES el archivo .gguf en disco. Apuntamos
//! llama-server directo a ese blob — cero copia de pesos.

use crate::config::Config;
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ModelKind {
    Chat,
    Embed,
}

#[derive(Debug, Clone)]
pub struct ModelEntry {
    /// Nombre canónico `modelo:tag` (ej. `qwen2.5:1.5b-instruct`).
    pub name: String,
    /// Path absoluto al archivo .gguf.
    pub gguf_path: PathBuf,
    pub size_bytes: u64,
    /// RFC3339 del mtime del blob.
    pub modified: String,
    pub kind: ModelKind,
    /// Origen del registro: `ollama` o `dir`.
    pub source: String,
    /// System prompt propio del manifest (capa `image.system`) —
    /// byebut-mistral trae el system prompt canónico de ByeBut.
    pub system_prompt: Option<String>,
    /// Params por defecto del manifest (capa `image.params`):
    /// num_ctx, num_predict, temperature, top_p, top_k, stop.
    pub default_params: Option<serde_json::Value>,
    /// Chat template del manifest (capa `image.template`), si existe.
    pub template: Option<String>,
}

fn is_embed_name(name: &str) -> bool {
    let n = name.to_lowercase();
    n.contains("embed") || n.contains("bge-") || n.contains("e5-") || n.contains("gte-")
}

fn kind_for(name: &str) -> ModelKind {
    // BYEBUT_LLM_EMBED_MODELS="a,b" fuerza kind=Embed por nombre.
    if let Ok(list) = std::env::var("BYEBUT_LLM_EMBED_MODELS") {
        if list
            .split(',')
            .any(|m| m.trim().eq_ignore_ascii_case(name))
        {
            return ModelKind::Embed;
        }
    }
    if is_embed_name(name) {
        ModelKind::Embed
    } else {
        ModelKind::Chat
    }
}

fn rfc3339_mtime(path: &Path) -> String {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| {
            chrono::DateTime::from_timestamp(d.as_secs() as i64, 0)
                .map(|dt| dt.to_rfc3339())
                .unwrap_or_default()
        })
        .unwrap_or_default()
}

struct ManifestInfo {
    name: String,
    weight_hex: String,
    weight_size: u64,
    system_prompt: Option<String>,
    params: Option<serde_json::Value>,
    template: Option<String>,
}

fn read_blob_text(blobs_dir: &Path, hex: &str) -> Option<String> {
    let p = blobs_dir.join(format!("sha256-{hex}"));
    std::fs::read_to_string(p).ok().map(|s| s.trim().to_string())
}

/// Parsea un manifest OCI de Ollama: nombre `modelo:tag`, digest del
/// layer de pesos (`image.model`), system prompt (`image.system`),
/// params (`image.params`) y chat template (`image.template`).
fn parse_manifest(path: &Path, blobs_dir: &Path) -> Option<ManifestInfo> {
    // .../library/<modelo>/<tag> — el tag es el nombre del archivo.
    let tag = path.file_name()?.to_str()?;
    let model = path.parent()?.file_name()?.to_str()?;
    let name = format!("{}:{}", model, tag);

    let raw = std::fs::read_to_string(path).ok()?;
    let v: serde_json::Value = serde_json::from_str(&raw).ok()?;
    let layers = v.get("layers")?.as_array()?;

    let mut weight: Option<(String, u64)> = None;
    let mut system_prompt = None;
    let mut params = None;
    let mut template = None;

    for layer in layers {
        let Some(mt) = layer.get("mediaType").and_then(|m| m.as_str()) else {
            continue;
        };
        let Some(digest) = layer.get("digest").and_then(|d| d.as_str()) else {
            continue;
        };
        let hex = digest.strip_prefix("sha256:").unwrap_or(digest).to_string();
        if mt.contains("image.model") {
            let size = layer.get("size").and_then(|s| s.as_u64()).unwrap_or(0);
            weight = Some((hex, size));
        } else if mt.contains("image.system") {
            system_prompt = read_blob_text(blobs_dir, &hex).filter(|s| !s.is_empty());
        } else if mt.contains("image.params") {
            params = read_blob_text(blobs_dir, &hex)
                .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok());
        } else if mt.contains("image.template") {
            template = read_blob_text(blobs_dir, &hex).filter(|s| !s.is_empty());
        }
    }

    let (weight_hex, weight_size) = weight?;
    Some(ManifestInfo {
        name,
        weight_hex,
        weight_size,
        system_prompt,
        params,
        template,
    })
}

/// Descubre todos los modelos disponibles. Barato: solo lee manifests
/// (~KBs), no toca los blobs.
pub fn discover(cfg: &Config) -> Vec<ModelEntry> {
    let mut entries: Vec<ModelEntry> = Vec::new();
    // Dedup por NOMBRE, no por blob: byebut-mistral comparte los pesos
    // de mistral:7b pero tiene system prompt/params/template propios.
    let mut seen_names: std::collections::HashSet<String> = std::collections::HashSet::new();
    let blobs_dir = cfg.ollama_models_dir.join("blobs");

    // 1) Manifests de Ollama (registry.ollama.ai + ollama.com en manifests-v2)
    for sub in ["manifests", "manifests-v2"] {
        let root = cfg.ollama_models_dir.join(sub);
        if !root.is_dir() {
            continue;
        }
        for entry in WalkDir::new(&root).into_iter().filter_map(|e| e.ok()) {
            if !entry.file_type().is_file() {
                continue;
            }
            let Some(info) = parse_manifest(entry.path(), &blobs_dir) else {
                continue;
            };
            let gguf = blobs_dir.join(format!("sha256-{}", info.weight_hex));
            if !gguf.is_file() || !seen_names.insert(info.name.clone()) {
                continue;
            }
            let modified = rfc3339_mtime(&gguf);
            entries.push(ModelEntry {
                kind: kind_for(&info.name),
                name: info.name,
                gguf_path: gguf,
                size_bytes: info.weight_size,
                modified,
                source: "ollama".to_string(),
                system_prompt: info.system_prompt,
                default_params: info.params,
                template: info.template,
            });
        }
    }

    // 2) .gguf sueltos en BYEBUT_LLM_MODELS_DIR
    if let Some(dir) = &cfg.extra_models_dir {
        for entry in WalkDir::new(dir).into_iter().filter_map(|e| e.ok()) {
            let p = entry.path();
            if !entry.file_type().is_file()
                || p.extension().and_then(|e| e.to_str()) != Some("gguf")
            {
                continue;
            }
            let Some(stem) = p.file_stem().and_then(|s| s.to_str()) else {
                continue;
            };
            if !seen_names.insert(stem.to_string()) {
                continue;
            }
            let size = std::fs::metadata(p).map(|m| m.len()).unwrap_or(0);
            let name = stem.to_string();
            entries.push(ModelEntry {
                kind: kind_for(&name),
                name,
                gguf_path: p.to_path_buf(),
                size_bytes: size,
                modified: rfc3339_mtime(p),
                source: "dir".to_string(),
                system_prompt: None,
                default_params: None,
                template: None,
            });
        }
    }

    // 3) Modelos remotos (provider=remote:<id>) — APIs OpenAI-compatible.
    // No tienen gguf ni runner: api.rs los intercepta antes de pool.ensure.
    // Solo se listan providers con API key configurada (honestidad: sin
    // key no se ofrece un modelo que no puede responder).
    for provider in crate::remote::providers() {
        if crate::remote::config_for(provider.id).is_none() {
            continue;
        }
        for name in provider.models {
            if seen_names.insert((*name).to_string()) {
                entries.push(ModelEntry {
                    // kind_for detecta "embed" en el nombre → ModelKind::Embed
                    // (gemini-embedding-001). El resto queda Chat.
                    kind: kind_for(name),
                    name: (*name).to_string(),
                    gguf_path: PathBuf::from(format!("remote://{name}")),
                    size_bytes: 0,
                    modified: String::new(),
                    source: format!("remote:{}", provider.id),
                    system_prompt: None,
                    default_params: None,
                    template: None,
                });
            }
        }
    }

    entries.sort_by(|a, b| a.name.cmp(&b.name));
    entries
}

/// Resuelve un nombre pedido a un ModelEntry: exacto, `nombre:latest`,
/// o match único por parte de modelo.
pub fn resolve<'a>(models: &'a [ModelEntry], requested: &str) -> Option<&'a ModelEntry> {
    let req = requested.trim();
    if req.is_empty() {
        return None;
    }
    if let Some(m) = models.iter().find(|m| m.name == req) {
        return Some(m);
    }
    // "qwen2.5" → "qwen2.5:latest" o match único "qwen2.5:*"
    if !req.contains(':') {
        let candidates: Vec<&ModelEntry> = models
            .iter()
            .filter(|m| m.name == format!("{req}:latest") || m.name.starts_with(&format!("{req}:")))
            .collect();
        if candidates.len() == 1 {
            return Some(candidates[0]);
        }
    }
    None
}

/// Estado de runner por modelo para /api/v1/models.
pub fn runner_states(
    models: &[ModelEntry],
    running: &HashMap<String, u16>,
) -> serde_json::Value {
    serde_json::json!({
        "models": models.iter().map(|m| serde_json::json!({
            "name": m.name,
            "size_bytes": m.size_bytes,
            "modified": m.modified,
            "kind": m.kind,
            "source": m.source,
            "gguf": m.gguf_path,
            "runner_port": running.get(&m.gguf_path.to_string_lossy().to_string()).copied(),
        })).collect::<Vec<_>>()
    })
}
