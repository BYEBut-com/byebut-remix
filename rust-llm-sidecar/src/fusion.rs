//! ByeBut Fusion — orquestación multi-modelo (análogo a Devin Fusion).
//!
//! Dos agentes con contextos propios por sesión:
//! - `main`: modelo frontier local (default `BYEBUT_FUSION_MAIN_MODEL`,
//!   qwen2.5-coder:7b). Planifica, interpreta ambigüedad y revisa.
//! - `sidekick`: modelo barato (default `BYEBUT_FUSION_SIDEKICK_MODEL`,
//!   qwen2.5:1.5b-instruct). Ejecuta subtareas mecánicas delegadas.
//!
//! El main delega escribiendo `[DELEGATE]...[/DELEGATE]` (formato
//! delimitado — los modelos ~7B no hacen function-calling confiable,
//! mismo aprendizaje que code_generation_agent). El sidekick corre con
//! su propio historial y el resultado vuelve al main.
//!
//! Routing dinámico: al compactar contexto (umbral
//! `BYEBUT_FUSION_COMPACT_TOKENS`) se evalúa swappear de modelo por rol
//! (`BYEBUT_FUSION_MAIN_MODELS` / `BYEBUT_FUSION_SIDEKICK_MODELS`,
//! listas separadas por coma) — el análogo local del "cambio de modelo
//! durante la compactación" del blog de Cognition.
//!
//! Costo: los modelos son locales — el "costo" real es tiempo/energía.
//! `est_cost_usd` es un proxy por tokens con tabla de precios por env
//! `BYEBUT_FUSION_PRICE_<MODELO>` (sanitizado) o defaults por tamaño.

use crate::api::{auth_ctx, AuthCtx};
use crate::models::{self, ModelKind};
use crate::store;
use crate::AppState;
use actix_web::{web, HttpRequest, HttpResponse};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Instant;
use uuid::Uuid;

// --- Config por env -----------------------------------------------------------

fn env_str(key: &str, default: &str) -> String {
    std::env::var(key)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| default.to_string())
}

fn env_usize(key: &str, default: usize) -> usize {
    std::env::var(key)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

pub fn default_main_model() -> String {
    env_str("BYEBUT_FUSION_MAIN_MODEL", "gemini-3.6-flash")
}

pub fn default_sidekick_model() -> String {
    env_str("BYEBUT_FUSION_SIDEKICK_MODEL", "gemini-flash-lite-latest")
}

fn max_delegations() -> usize {
    env_usize("BYEBUT_FUSION_MAX_DELEGATIONS", 3)
}

fn compact_tokens() -> usize {
    env_usize("BYEBUT_FUSION_COMPACT_TOKENS", 6000)
}

fn candidate_models(env_key: &str, current: &str) -> Vec<String> {
    let list: Vec<String> = std::env::var(env_key)
        .unwrap_or_default()
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    if list.is_empty() {
        vec![current.to_string()]
    } else {
        list
    }
}

/// Precio proxy USD por 1M tokens (prompt+completion). Override por env
/// `BYEBUT_FUSION_PRICE_<MODELO_SANITIZADO>`; default por tamaño del nombre.
fn price_per_1m(model: &str) -> f64 {
    let sanitized: String = model
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect::<String>()
        .to_uppercase();
    if let Ok(v) = std::env::var(format!("BYEBUT_FUSION_PRICE_{sanitized}")) {
        if let Ok(f) = v.parse::<f64>() {
            return f;
        }
    }
    let lower = model.to_lowercase();
    if lower.contains("1.5b") || lower.contains("0.5b") || lower.contains("3b") {
        0.01
    } else if lower.contains("7b") || lower.contains("8b") {
        0.03
    } else {
        0.08
    }
}

// --- Estado de sesión ----------------------------------------------------------

#[derive(Debug)]
pub struct SessionState {
    pub task: String,
    /// task_type del caller (si lo declaró) — se propaga a llm_requests
    /// para el routing aprendido en vez del label genérico fusion_*.
    pub task_type: Option<String>,
    pub owner_key: String,
    pub main_model: String,
    pub sidekick_model: String,
    pub main_messages: Vec<Value>,
    pub sidekick_messages: Vec<Value>,
    // Tokens por rol (para costo diferenciado).
    pub main_pt: i64,
    pub main_ct: i64,
    pub sidekick_pt: i64,
    pub sidekick_ct: i64,
    pub turns: u32,
    pub compactions: u32,
    pub model_path: Vec<Value>,
    pub created_at: String,
}

pub struct FusionSession {
    pub id: String,
    pub state: tokio::sync::Mutex<SessionState>,
}

/// Registro global de sesiones: id → Arc<FusionSession>. El mapa se
/// lockea solo para lookup/insert (corto); el estado de cada sesión
/// tiene su propio tokio::Mutex para no serializar sesiones distintas.
pub type FusionRegistry = Arc<Mutex<HashMap<String, Arc<FusionSession>>>>;

// --- Inferencia interna ---------------------------------------------------------

struct ChatOutcome {
    content: String,
    prompt_tokens: i64,
    completion_tokens: i64,
}

/// Llamada directa al runner del modelo (no pasa por los handlers HTTP
/// de api.rs — fusion necesita historial propio por rol). Loguea en
/// llm_requests con endpoint `fusion_*` + task_type para el routing
/// aprendido.
async fn chat_once(
    state: &AppState,
    auth: &AuthCtx,
    model_name: &str,
    messages: &[Value],
    max_tokens: u32,
    endpoint: &str,
    task_type: &str,
) -> Result<ChatOutcome, String> {
    let start = Instant::now();
    let models = models::discover(&state.cfg);
    let model = models::resolve(&models, model_name)
        .cloned()
        .ok_or_else(|| format!("model '{}' not found", model_name))?;
    if model.kind == ModelKind::Embed {
        return Err(format!("model '{}' is an embedding model", model.name));
    }
    // Modelos remotos (gemini-*, groq, etc.) NO pasan por llama-server:
    // ensure() spawnearía un runner con gguf_path="remote://..." que nunca
    // carga y termina en churn evict/spawn que ahoga el health del sidecar.
    if crate::remote::is_remote(&model.source) {
        return chat_once_remote(state, auth, &model, messages, max_tokens, endpoint, task_type)
            .await;
    }
    let port = state
        .pool
        .ensure(&model)
        .await
        .map_err(|e| format!("runner unavailable for '{}': {}", model.name, e))?;
    let base = format!("http://127.0.0.1:{}", port);

    // Params del manifest si existen; defaults conservadores.
    let manifest_temp = model
        .default_params
        .as_ref()
        .and_then(|p| p.get("temperature"))
        .and_then(|v| v.as_f64());
    let payload = json!({
        "model": model.name,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": manifest_temp.unwrap_or(0.6),
        "top_p": 0.9,
        "stream": false,
    });

    let resp = state
        .http
        .post(format!("{}/v1/chat/completions", base))
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("runner request failed: {}", e))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        store::log_request_typed(
            &auth.key,
            &model.name,
            endpoint,
            0,
            0,
            start.elapsed().as_millis() as i64,
            "runner_error",
            Some(task_type),
        );
        return Err(format!(
            "runner {}: {}",
            status,
            &text[..text.len().min(300)]
        ));
    }

    let v: Value = resp
        .json()
        .await
        .map_err(|e| format!("bad runner JSON: {}", e))?;
    let content = v
        .pointer("/choices/0/message/content")
        .and_then(|c| c.as_str())
        .unwrap_or("")
        .to_string();
    let usage = v.get("usage").cloned().unwrap_or(json!({}));
    let pt = usage
        .get("prompt_tokens")
        .and_then(|t| t.as_i64())
        .unwrap_or(0);
    let ct = usage
        .get("completion_tokens")
        .and_then(|t| t.as_i64())
        .unwrap_or(0);
    store::bump_usage(&auth.key, pt, ct);
    store::log_request_typed(
        &auth.key,
        &model.name,
        endpoint,
        pt,
        ct,
        start.elapsed().as_millis() as i64,
        "ok",
        Some(task_type),
    );
    Ok(ChatOutcome {
        content,
        prompt_tokens: pt,
        completion_tokens: ct,
    })
}

/// Camino remoto de chat_once: misma firma de ChatOutcome pero hablando
/// con el provider OpenAI-compatible (Gemini/Groq/xAI/OpenAI/Mistral)
/// en vez de un runner llama.cpp local.
async fn chat_once_remote(
    state: &AppState,
    auth: &AuthCtx,
    model: &crate::models::ModelEntry,
    messages: &[Value],
    max_tokens: u32,
    endpoint: &str,
    task_type: &str,
) -> Result<ChatOutcome, String> {
    let start = Instant::now();
    let Some(rcfg) = crate::remote::provider_of(&model.source).and_then(crate::remote::config_for)
    else {
        return Err(format!(
            "remote model '{}' has no API key configured",
            model.name
        ));
    };
    let payload = crate::remote::openai_payload(
        &model.name,
        messages.to_vec(),
        false,
        max_tokens as u64,
        0.6,
        0.9,
        None,
    );
    let resp = crate::remote::chat_completion(&state.http, &rcfg, &payload)
        .await
        .map_err(|e| format!("remote chat failed: {e}"))?;
    if !resp.status().is_success() {
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        store::log_request_typed(
            &auth.key,
            &model.name,
            endpoint,
            0,
            0,
            start.elapsed().as_millis() as i64,
            "remote_error",
            Some(task_type),
        );
        return Err(format!(
            "remote {}: {}",
            status,
            &text[..text.len().min(300)]
        ));
    }
    let v: Value = resp
        .json()
        .await
        .map_err(|e| format!("bad remote JSON: {}", e))?;
    let (pt, ct) = crate::remote::extract_usage(&v);
    store::bump_usage(&auth.key, pt, ct);
    store::log_request_typed(
        &auth.key,
        &model.name,
        endpoint,
        pt,
        ct,
        start.elapsed().as_millis() as i64,
        "ok",
        Some(task_type),
    );
    Ok(ChatOutcome {
        content: crate::remote::extract_content(&v),
        prompt_tokens: pt,
        completion_tokens: ct,
    })
}

// --- Prompts de rol ---------------------------------------------------------------

fn main_system_prompt(max_del: usize) -> String {
    format!(
        "Sos el agente principal de una sesión ByeBut Fusion. Tenés un sidekick \
         barato que ejecuta subtareas mecánicas con su propio contexto.\n\n\
         REGLAS:\n\
         - Delegá al sidekick todo trabajo mecánico: lecturas, transforms \
         simples, generación de boilerplate, verificación tediosa.\n\
         - Hacé vos: el plan, la interpretación de ambigüedades, las \
         decisiones de diseño y la revisión final.\n\
         - Para delegar escribí EXACTAMENTE este bloque (máximo {max_del} \
         por turno):\n\
         [DELEGATE]\n<subtarea autocontenida con TODO el contexto necesario>\n[/DELEGATE]\n\
         - El sidekick responde solo con el resultado pedido.\n\
         - Si el sidekick falla o la tarea requiere criterio, resolvelo vos.\n\
         - Cuando tengas el resultado del sidekick, sintetizá la respuesta \
         final para el usuario.",
        max_del = max_del
    )
}

fn sidekick_system_prompt() -> &'static str {
    "Sos el sidekick de ByeBut Fusion: ejecutás subtareas mecánicas \
     delegadas por el agente principal. Respondé SOLO con el resultado \
     pedido — sin preámbulos, sin disculpas, sin markdown extra. Si te \
     falta contexto para cumplir, decilo explícitamente en una línea."
}

// --- Parsing de delegación ---------------------------------------------------------

/// Extrae bloques [DELEGATE]...[/DELEGATE] (case-insensitive, tolera
/// espacios/fences). Devuelve (texto_visible, subtareas).
pub fn extract_delegations(text: &str) -> (String, Vec<String>) {
    let mut visible = String::with_capacity(text.len());
    let mut tasks = Vec::new();
    let mut cursor = 0usize;
    let bytes = text.as_bytes();

    while cursor < bytes.len() {
        // Buscar [delegate] case-insensitive desde cursor.
        let found = find_ci(bytes, cursor, b"[delegate]");
        let Some(start) = found else {
            visible.push_str(&text[cursor..]);
            break;
        };
        visible.push_str(&text[cursor..start]);
        let content_start = start + "[delegate]".len();
        let Some(end) = find_ci(bytes, content_start, b"[/delegate]") else {
            // Tag de cierre ausente: lo que sigue se trata como visible.
            visible.push_str(&text[start..]);
            break;
        };
        let task = text[content_start..end].trim().to_string();
        if !task.is_empty() {
            tasks.push(task);
        }
        cursor = end + "[/delegate]".len();
    }
    (visible.trim().to_string(), tasks)
}

fn find_ci(haystack: &[u8], from: usize, needle: &[u8]) -> Option<usize> {
    if needle.is_empty() || haystack.len() < needle.len() {
        return None;
    }
    haystack[from..]
        .windows(needle.len())
        .position(|w| w.eq_ignore_ascii_case(needle))
        .map(|p| p + from)
}

// --- Compactación y cambio de modelo ----------------------------------------------

fn estimate_tokens(messages: &[Value]) -> usize {
    let chars: usize = messages
        .iter()
        .filter_map(|m| m.get("content").and_then(|c| c.as_str()))
        .map(|s| s.len())
        .sum();
    chars / 4
}

/// Decide el próximo modelo del rol en una compactación: rota por la
/// lista de candidatos y prefiere "coder" si el último input huele a
/// debugging/código. Devuelve None si no hay alternativa.
fn pick_next_model(candidates: &[String], current: &str, hint: &str) -> Option<String> {
    if candidates.len() < 2 {
        return None;
    }
    let lower = hint.to_lowercase();
    let wants_code = [
        "error", "bug", "fail", "debug", "fix", "test", "compile", "refactor",
    ]
    .iter()
    .any(|k| lower.contains(k));
    if wants_code {
        if let Some(c) = candidates
            .iter()
            .find(|m| *m != current && m.to_lowercase().contains("coder"))
        {
            return Some(c.clone());
        }
    }
    // Round-robin: el siguiente candidato distinto del actual.
    let idx = candidates.iter().position(|m| m == current).unwrap_or(0);
    for offset in 1..candidates.len() {
        let cand = &candidates[(idx + offset) % candidates.len()];
        if cand != current {
            return Some(cand.clone());
        }
    }
    None
}

/// Compacta el historial del main si supera el umbral. Al compactar,
/// evalúa cambio de modelo (routing dinámico mid-session). Devuelve
/// true si hubo compactación.
async fn maybe_compact(
    state: &AppState,
    auth: &AuthCtx,
    s: &mut SessionState,
) -> Result<bool, String> {
    let threshold = compact_tokens();
    if estimate_tokens(&s.main_messages) < threshold {
        return Ok(false);
    }

    // Transcript para resumir (últimos ~12 mensajes, truncados).
    let transcript: String = s
        .main_messages
        .iter()
        .rev()
        .take(12)
        .rev()
        .filter_map(|m| {
            let role = m.get("role").and_then(|r| r.as_str()).unwrap_or("?");
            let content = m.get("content").and_then(|c| c.as_str()).unwrap_or("");
            Some(format!("{role}: {:.600}", content))
        })
        .collect::<Vec<_>>()
        .join("\n");

    // Resumen vía sidekick (barato) — no ensucia su historial de trabajo.
    let summary_msgs = vec![
        json!({"role": "system", "content": sidekick_system_prompt()}),
        json!({"role": "user", "content": format!(
            "Resumí esta conversación en máximo 15 viñetas, conservando: \
             objetivo del usuario, decisiones tomadas, resultados del \
             sidekick y trabajo pendiente.\n\n{}", transcript
        )}),
    ];
    let summary = chat_once(
        state,
        auth,
        &s.sidekick_model,
        &summary_msgs,
        700,
        "fusion_compact",
        "fusion_compact",
    )
    .await
    .map(|o| {
        s.sidekick_pt += o.prompt_tokens;
        s.sidekick_ct += o.completion_tokens;
        o.content
    })
    .unwrap_or_else(|_| "[resumen no disponible — compactación forzada]".to_string());

    // Nuevo historial: system + resumen + últimos 2 mensajes.
    let system = s.main_messages.first().cloned().unwrap_or_else(
        || json!({"role":"system","content": main_system_prompt(max_delegations())}),
    );
    let tail: Vec<Value> = s
        .main_messages
        .iter()
        .rev()
        .take(2)
        .rev()
        .cloned()
        .collect();
    let mut new_messages = vec![
        system,
        json!({"role":"user","content": format!("[CONTEXTO COMPACTADO]\n{}", summary)}),
    ];
    new_messages.extend(tail);
    s.main_messages = new_messages;
    s.compactions += 1;

    // Routing dinámico: evaluar swap de modelo por rol.
    let hint = s
        .main_messages
        .iter()
        .rev()
        .find(|m| m.get("role").and_then(|r| r.as_str()) == Some("user"))
        .and_then(|m| m.get("content").and_then(|c| c.as_str()))
        .unwrap_or("")
        .to_string();
    let turn = s.turns;
    let mains = candidate_models("BYEBUT_FUSION_MAIN_MODELS", &s.main_model);
    if let Some(next) = pick_next_model(&mains, &s.main_model, &hint) {
        // Validar que el modelo exista antes de swappear.
        let models = models::discover(&state.cfg);
        if models::resolve(&models, &next).is_some() {
            let from = s.main_model.clone();
            s.main_model = next.clone();
            s.model_path.push(json!({
                "role": "main", "from": from, "to": next,
                "reason": "compaction_rotate", "turn": turn,
            }));
        }
    }
    let sides = candidate_models("BYEBUT_FUSION_SIDEKICK_MODELS", &s.sidekick_model);
    if let Some(next) = pick_next_model(&sides, &s.sidekick_model, &hint) {
        let models = models::discover(&state.cfg);
        if models::resolve(&models, &next).is_some() {
            let from = s.sidekick_model.clone();
            s.sidekick_model = next.clone();
            s.model_path.push(json!({
                "role": "sidekick", "from": from, "to": next,
                "reason": "compaction_rotate", "turn": turn,
            }));
        }
    }

    Ok(true)
}

// --- Handlers HTTP -------------------------------------------------------------------

#[derive(Debug, Deserialize)]
pub struct CreateSessionReq {
    pub task: String,
    #[serde(default)]
    pub task_type: Option<String>,
    pub main_model: Option<String>,
    pub sidekick_model: Option<String>,
}

/// POST /api/v1/fusion/session — crea sesión main+sidekick.
pub async fn create_session(
    state: web::Data<AppState>,
    req: HttpRequest,
    body: web::Json<CreateSessionReq>,
) -> HttpResponse {
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return HttpResponse::Unauthorized().json(json!({"error": "invalid API key"}));
    }
    if let Err(resp) = crate::api::check_quota(&auth) {
        return resp;
    }

    let models = models::discover(&state.cfg);
    let main_name = body.main_model.clone().unwrap_or_else(default_main_model);
    let sidekick_name = body
        .sidekick_model
        .clone()
        .unwrap_or_else(default_sidekick_model);

    let main = match models::resolve(&models, &main_name) {
        Some(m) if m.kind == ModelKind::Chat => m.clone(),
        _ => {
            return HttpResponse::BadRequest().json(json!({
                "error": format!("main_model '{}' not found or not a chat model", main_name),
                "available": models.iter().filter(|m| m.kind == ModelKind::Chat).map(|m| m.name.clone()).collect::<Vec<_>>(),
            }));
        }
    };
    let sidekick = match models::resolve(&models, &sidekick_name) {
        Some(m) if m.kind == ModelKind::Chat => m.clone(),
        _ => {
            return HttpResponse::BadRequest().json(json!({
                "error": format!("sidekick_model '{}' not found or not a chat model", sidekick_name),
            }));
        }
    };

    let max_del = max_delegations();
    let id = Uuid::new_v4().to_string();
    let session = Arc::new(FusionSession {
        id: id.clone(),
        state: tokio::sync::Mutex::new(SessionState {
            task: body.task.clone(),
            task_type: body.task_type.clone(),
            owner_key: auth.key.clone(),
            main_model: main.name.clone(),
            sidekick_model: sidekick.name.clone(),
            main_messages: vec![
                json!({"role": "system", "content": main_system_prompt(max_del)}),
                json!({"role": "user", "content": body.task}),
            ],
            sidekick_messages: vec![json!({
                "role": "system",
                "content": sidekick_system_prompt(),
            })],
            main_pt: 0,
            main_ct: 0,
            sidekick_pt: 0,
            sidekick_ct: 0,
            turns: 0,
            compactions: 0,
            model_path: vec![json!({
                "role": "init",
                "main": main.name,
                "sidekick": sidekick.name,
                "reason": "session_create",
            })],
            created_at: chrono::Utc::now().to_rfc3339(),
        }),
    });

    state
        .fusion
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .insert(id.clone(), session);

    HttpResponse::Ok().json(json!({
        "session_id": id,
        "task": body.task,
        "main_model": main.name,
        "sidekick_model": sidekick.name,
        "max_delegations_per_turn": max_del,
        "compact_tokens_threshold": compact_tokens(),
    }))
}

#[derive(Debug, Deserialize)]
pub struct TurnReq {
    /// Input extra del usuario. Si falta, el turno procesa lo que haya
    /// pendiente (p.ej. resultados de delegación previos).
    pub input: Option<String>,
    pub max_tokens: Option<u32>,
}

/// POST /api/v1/fusion/session/{id}/turn — corre un turno del loop
/// main↔sidekick hasta respuesta final del main.
pub async fn session_turn(
    state: web::Data<AppState>,
    req: HttpRequest,
    path: web::Path<String>,
    body: web::Json<TurnReq>,
) -> HttpResponse {
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return HttpResponse::Unauthorized().json(json!({"error": "invalid API key"}));
    }
    if let Err(resp) = crate::api::check_quota(&auth) {
        return resp;
    }
    let id = path.into_inner();
    let session = match state
        .fusion
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .get(&id)
        .cloned()
    {
        Some(s) => s,
        None => return HttpResponse::NotFound().json(json!({"error": "session not found"})),
    };

    let mut s = session.state.lock().await;
    s.turns += 1;
    let turn_n = s.turns;

    if let Some(input) = &body.input {
        if !input.trim().is_empty() {
            s.main_messages
                .push(json!({"role": "user", "content": input}));
        }
    }

    let max_del = max_delegations();
    let max_tokens = body.max_tokens.unwrap_or(1200);
    let session_task_type = s.task_type.clone();
    let mut delegations_log: Vec<Value> = Vec::new();
    let mut final_text = String::new();
    let mut last_error: Option<String> = None;

    // Loop: main responde → si delega, sidekick ejecuta → main sintetiza.
    for _round in 0..=max_del {
        if let Err(e) = maybe_compact(&state, &auth, &mut s).await {
            last_error = Some(format!("compaction failed: {}", e));
            break;
        }

        let main_model = s.main_model.clone();
        let msgs = s.main_messages.clone();
        let outcome = chat_once(
            &state,
            &auth,
            &main_model,
            &msgs,
            max_tokens,
            "fusion_main",
            session_task_type.as_deref().unwrap_or("fusion_turn"),
        )
        .await;

        let outcome = match outcome {
            Ok(o) => o,
            Err(e) => {
                last_error = Some(e);
                break;
            }
        };
        s.main_pt += outcome.prompt_tokens;
        s.main_ct += outcome.completion_tokens;
        s.main_messages
            .push(json!({"role": "assistant", "content": outcome.content}));

        let (visible, tasks) = extract_delegations(&outcome.content);
        if tasks.is_empty() {
            final_text = if visible.is_empty() {
                outcome.content.clone()
            } else {
                visible
            };
            break;
        }

        // Ejecutar delegaciones con el sidekick (contexto propio).
        let sidekick_model = s.sidekick_model.clone();
        for task_text in tasks
            .iter()
            .take(max_del.saturating_sub(delegations_log.len()))
        {
            s.sidekick_messages
                .push(json!({"role": "user", "content": task_text}));
            let sk_msgs = s.sidekick_messages.clone();
            let sk = chat_once(
                &state,
                &auth,
                &sidekick_model,
                &sk_msgs,
                max_tokens,
                "fusion_sidekick",
                session_task_type.as_deref().unwrap_or("fusion_delegate"),
            )
            .await;
            match sk {
                Ok(o) => {
                    s.sidekick_pt += o.prompt_tokens;
                    s.sidekick_ct += o.completion_tokens;
                    s.sidekick_messages
                        .push(json!({"role": "assistant", "content": o.content}));
                    delegations_log.push(json!({
                        "task": task_text,
                        "model": sidekick_model,
                        "tokens": o.prompt_tokens + o.completion_tokens,
                    }));
                    s.main_messages.push(json!({
                        "role": "user",
                        "content": format!("[SIDEKICK RESULT]\n{}", o.content),
                    }));
                }
                Err(e) => {
                    delegations_log.push(json!({
                        "task": task_text,
                        "model": sidekick_model,
                        "error": e,
                    }));
                    s.main_messages.push(json!({
                        "role": "user",
                        "content": format!("[SIDEKICK ERROR]\n{}", e),
                    }));
                }
            }
        }
        // Si quedan delegaciones sin ejecutar por el tope, las strippeamos
        // del historial implícitamente (ya están en el assistant msg) y
        // forzamos respuesta final en la próxima vuelta.
        if delegations_log.len() >= max_del {
            // Última oportunidad: pedir respuesta final sin más delegación.
            s.main_messages.push(json!({
                "role": "user",
                "content": "[SYSTEM] Tope de delegaciones alcanzado. Respondé al usuario con lo que tenés, sin nuevos bloques [DELEGATE].",
            }));
        }
    }

    if final_text.is_empty() {
        final_text = format!(
            "[fusion] no se produjo respuesta final{}",
            last_error
                .as_ref()
                .map(|e| format!(" — error: {}", e))
                .unwrap_or_default()
        );
    }

    let est_cost = ((s.main_pt + s.main_ct) as f64 / 1_000_000.0 * price_per_1m(&s.main_model))
        + ((s.sidekick_pt + s.sidekick_ct) as f64 / 1_000_000.0 * price_per_1m(&s.sidekick_model));

    HttpResponse::Ok().json(json!({
        "session_id": id,
        "turn": turn_n,
        "response": final_text,
        "delegations": delegations_log,
        "models": {"main": s.main_model, "sidekick": s.sidekick_model},
        "tokens": {
            "main_prompt": s.main_pt, "main_completion": s.main_ct,
            "sidekick_prompt": s.sidekick_pt, "sidekick_completion": s.sidekick_ct,
        },
        "est_cost_usd": est_cost,
        "compactions": s.compactions,
        "model_path": s.model_path,
        "error": last_error,
    }))
}

#[derive(Debug, Deserialize)]
pub struct DelegateReq {
    pub task: String,
    pub max_tokens: Option<u32>,
}

/// POST /api/v1/fusion/session/{id}/delegate — delegación manual
/// forzada al sidekick (sin pasar por el main).
pub async fn session_delegate(
    state: web::Data<AppState>,
    req: HttpRequest,
    path: web::Path<String>,
    body: web::Json<DelegateReq>,
) -> HttpResponse {
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return HttpResponse::Unauthorized().json(json!({"error": "invalid API key"}));
    }
    if let Err(resp) = crate::api::check_quota(&auth) {
        return resp;
    }
    let id = path.into_inner();
    let session = match state
        .fusion
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .get(&id)
        .cloned()
    {
        Some(s) => s,
        None => return HttpResponse::NotFound().json(json!({"error": "session not found"})),
    };

    let mut s = session.state.lock().await;
    s.sidekick_messages
        .push(json!({"role": "user", "content": body.task}));
    let model = s.sidekick_model.clone();
    let msgs = s.sidekick_messages.clone();
    let tt = s.task_type.clone();
    let outcome = chat_once(
        &state,
        &auth,
        &model,
        &msgs,
        body.max_tokens.unwrap_or(1200),
        "fusion_sidekick",
        tt.as_deref().unwrap_or("fusion_delegate_manual"),
    )
    .await;

    match outcome {
        Ok(o) => {
            s.sidekick_pt += o.prompt_tokens;
            s.sidekick_ct += o.completion_tokens;
            s.sidekick_messages
                .push(json!({"role": "assistant", "content": o.content}));
            HttpResponse::Ok().json(json!({
                "session_id": id,
                "model": model,
                "response": o.content,
                "tokens": o.prompt_tokens + o.completion_tokens,
            }))
        }
        Err(e) => HttpResponse::BadGateway().json(json!({"error": e})),
    }
}

#[derive(Debug, Deserialize)]
pub struct SwitchReq {
    /// "main" | "sidekick"
    pub role: String,
    pub model: String,
}

/// POST /api/v1/fusion/session/{id}/switch — cambio manual de modelo
/// mid-session (el análogo manual del routing durante compactación).
pub async fn session_switch(
    state: web::Data<AppState>,
    req: HttpRequest,
    path: web::Path<String>,
    body: web::Json<SwitchReq>,
) -> HttpResponse {
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return HttpResponse::Unauthorized().json(json!({"error": "invalid API key"}));
    }
    let id = path.into_inner();
    let session = match state
        .fusion
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .get(&id)
        .cloned()
    {
        Some(s) => s,
        None => return HttpResponse::NotFound().json(json!({"error": "session not found"})),
    };

    let models = models::discover(&state.cfg);
    let resolved = models::resolve(&models, &body.model);
    let Some(m) = resolved else {
        return HttpResponse::BadRequest().json(json!({
            "error": format!("model '{}' not found", body.model),
        }));
    };
    if m.kind != ModelKind::Chat {
        return HttpResponse::BadRequest().json(json!({
            "error": format!("model '{}' is not a chat model", m.name),
        }));
    }

    let mut s = session.state.lock().await;
    let role = body.role.to_lowercase();
    let turn = s.turns;
    match role.as_str() {
        "main" => {
            let from = s.main_model.clone();
            s.main_model = m.name.clone();
            s.model_path.push(json!({
                "role": "main", "from": from, "to": m.name,
                "reason": "manual_switch", "turn": turn,
            }));
        }
        "sidekick" => {
            let from = s.sidekick_model.clone();
            s.sidekick_model = m.name.clone();
            s.model_path.push(json!({
                "role": "sidekick", "from": from, "to": m.name,
                "reason": "manual_switch", "turn": turn,
            }));
        }
        _ => {
            return HttpResponse::BadRequest().json(json!({
                "error": "role must be 'main' or 'sidekick'",
            }));
        }
    }

    HttpResponse::Ok().json(json!({
        "session_id": id,
        "role": role,
        "model": m.name,
        "model_path": s.model_path,
    }))
}

/// GET /api/v1/fusion/session/{id} — estado de la sesión.
pub async fn get_session(
    state: web::Data<AppState>,
    req: HttpRequest,
    path: web::Path<String>,
) -> HttpResponse {
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return HttpResponse::Unauthorized().json(json!({"error": "invalid API key"}));
    }
    let id = path.into_inner();
    let session = match state
        .fusion
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .get(&id)
        .cloned()
    {
        Some(s) => s,
        None => return HttpResponse::NotFound().json(json!({"error": "session not found"})),
    };
    let s = session.state.lock().await;
    let est_cost = ((s.main_pt + s.main_ct) as f64 / 1_000_000.0 * price_per_1m(&s.main_model))
        + ((s.sidekick_pt + s.sidekick_ct) as f64 / 1_000_000.0 * price_per_1m(&s.sidekick_model));
    HttpResponse::Ok().json(json!({
        "session_id": id,
        "task": s.task,
        "models": {"main": s.main_model, "sidekick": s.sidekick_model},
        "turns": s.turns,
        "compactions": s.compactions,
        "tokens": {
            "main_prompt": s.main_pt, "main_completion": s.main_ct,
            "sidekick_prompt": s.sidekick_pt, "sidekick_completion": s.sidekick_ct,
        },
        "est_cost_usd": est_cost,
        "model_path": s.model_path,
        "created_at": s.created_at,
        "main_messages": s.main_messages.len(),
        "sidekick_messages": s.sidekick_messages.len(),
    }))
}

/// DELETE /api/v1/fusion/session/{id} — libera la sesión.
pub async fn delete_session(
    state: web::Data<AppState>,
    req: HttpRequest,
    path: web::Path<String>,
) -> HttpResponse {
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return HttpResponse::Unauthorized().json(json!({"error": "invalid API key"}));
    }
    let id = path.into_inner();
    let removed = state
        .fusion
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .remove(&id)
        .is_some();
    if removed {
        HttpResponse::Ok().json(json!({"deleted": id}))
    } else {
        HttpResponse::NotFound().json(json!({"error": "session not found"}))
    }
}

/// GET /api/v1/fusion/models — modelos chat disponibles + sugerencias
/// de pares main/sidekick (main = más grandes, sidekick = más chicos).
pub async fn fusion_models(state: web::Data<AppState>) -> HttpResponse {
    let models = models::discover(&state.cfg);
    let mut chat: Vec<&models::ModelEntry> = models
        .iter()
        .filter(|m| m.kind == ModelKind::Chat)
        .collect();
    chat.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));

    let list: Vec<Value> = chat
        .iter()
        .map(|m| {
            json!({
                "name": m.name,
                "size_bytes": m.size_bytes,
                "source": m.source,
                "price_usd_per_1m": price_per_1m(&m.name),
            })
        })
        .collect();

    let suggested_main: Vec<String> = chat.iter().take(3).map(|m| m.name.clone()).collect();
    let suggested_sidekick: Vec<String> =
        chat.iter().rev().take(2).map(|m| m.name.clone()).collect();

    HttpResponse::Ok().json(json!({
        "models": list,
        "suggested": {
            "main_candidates": suggested_main,
            "sidekick_candidates": suggested_sidekick,
            "defaults": {
                "main": default_main_model(),
                "sidekick": default_sidekick_model(),
            },
        },
        "config": {
            "max_delegations": max_delegations(),
            "compact_tokens": compact_tokens(),
            "main_models_env": "BYEBUT_FUSION_MAIN_MODELS",
            "sidekick_models_env": "BYEBUT_FUSION_SIDEKICK_MODELS",
        },
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn delegate_parsing_basic() {
        let text = "Voy a delegar.\n[DELEGATE]\n(leé el archivo foo.rs)\n[/DELEGATE]\nListo.";
        let (visible, tasks) = extract_delegations(text);
        assert_eq!(tasks, vec!["(leé el archivo foo.rs)".to_string()]);
        assert!(visible.contains("Voy a delegar."));
        assert!(visible.contains("Listo."));
        assert!(!visible.contains("DELEGATE"));
    }

    #[test]
    fn delegate_parsing_case_insensitive() {
        let text = "[delegate]task one[/Delegate]";
        let (_, tasks) = extract_delegations(text);
        assert_eq!(tasks, vec!["task one".to_string()]);
    }

    #[test]
    fn delegate_parsing_multiple() {
        let text = "[DELEGATE]a[/DELEGATE] medio [DELEGATE]b[/DELEGATE]";
        let (_, tasks) = extract_delegations(text);
        assert_eq!(tasks, vec!["a".to_string(), "b".to_string()]);
    }

    #[test]
    fn delegate_parsing_unclosed_is_visible() {
        let text = "texto [DELEGATE] sin cierre";
        let (visible, tasks) = extract_delegations(text);
        assert!(tasks.is_empty());
        assert!(visible.contains("[DELEGATE]"));
    }

    #[test]
    fn pick_next_prefers_coder_on_debug_hint() {
        let cands = vec![
            "qwen2.5:1.5b-instruct".to_string(),
            "qwen2.5-coder:7b".to_string(),
        ];
        let next = pick_next_model(&cands, "qwen2.5:1.5b-instruct", "fix the bug");
        assert_eq!(next.as_deref(), Some("qwen2.5-coder:7b"));
    }

    #[test]
    fn pick_next_none_with_single_candidate() {
        let cands = vec!["a".to_string()];
        assert!(pick_next_model(&cands, "a", "anything").is_none());
    }

    #[test]
    fn estimate_tokens_rough() {
        let msgs = vec![
            json!({"role":"user","content":"x".repeat(400)}),
            json!({"role":"assistant","content":"y".repeat(400)}),
        ];
        assert_eq!(estimate_tokens(&msgs), 200);
    }
}
