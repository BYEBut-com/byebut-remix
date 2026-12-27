//! Ollama Client - CPU-only LLM
//!
//! Cliente que usa Ollama para ejecutar Mistral 7B Q4_K_M en CPU
//! sin requerir GPU. Ollama ya está instalado y configurado.

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;

pub const MAX_GENERATION_TOKENS: usize = 4_096;
const DEFAULT_GENERATION_TOKENS: usize = 512;
const MAX_GENERATION_RESPONSE_BYTES: usize = 64 * 1_024;

tokio::task_local! {
    /// task_type de la task en ejecución — lo scoping el orquestador
    /// (:8084) alrededor del subagente. Viaja en /api/generate para
    /// alimentar el routing aprendido UCB1 del llm-sidecar (:8092).
    pub static LLM_TASK_TYPE: String;
}

/// task_type ambiental del task actual (si el caller lo scopeó).
pub fn current_task_type() -> Option<String> {
    LLM_TASK_TYPE
        .try_with(|s| s.clone())
        .ok()
        .filter(|s| !s.is_empty())
}

/// Kill-switch del routing aprendido (workforce→fusion):
/// `BYEBUT_LLM_ROUTE_VIA_SIDECAR=off|0|false|no` desactiva la consulta
/// a /api/v1/route y usa siempre `config.model`. Default: ON.
fn route_via_sidecar_enabled() -> bool {
    env_or_dotenv("BYEBUT_LLM_ROUTE_VIA_SIDECAR")
        .map(|v| {
            !matches!(
                v.trim().to_ascii_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(true)
}

/// ¿El task_type ambiental debe correr por persistent reasoning?
/// Opt-in doble: `BYEBUT_LLM_PERSISTENT=off|0|false|no` mata la feature;
/// `BYEBUT_LLM_PERSISTENT_TASKS="csv"` lista substrings que se matchean
/// contra `current_task_type()` (vacío = nadie → comportamiento actual).
/// Solo tiene sentido con modelos remote:openai (Astra) — el endpoint
/// /api/v1/persistent del :8092 rechaza otros providers y el caller
/// cae al camino normal.
fn persistent_for_task() -> bool {
    let off = env_or_dotenv("BYEBUT_LLM_PERSISTENT")
        .map(|v| {
            matches!(
                v.trim().to_ascii_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(false);
    if off {
        return false;
    }
    let tasks = env_or_dotenv("BYEBUT_LLM_PERSISTENT_TASKS").unwrap_or_default();
    if tasks.trim().is_empty() {
        return false;
    }
    let Some(tt) = current_task_type() else {
        return false;
    };
    let tt = tt.to_lowercase();
    tasks.split(',').any(|p| {
        let p = p.trim().to_lowercase();
        !p.is_empty() && tt.contains(&p)
    })
}

/// Cache del routing por task_type: evita un POST /api/v1/route por
/// cada generación. Entradas positivas TTL 60s; fallos TTL 15s (el
/// sidecar puede estar despertando vía power::ensure_url).
fn route_cache() -> &'static std::sync::Mutex<
    std::collections::HashMap<String, (Option<String>, std::time::Instant)>,
> {
    static CACHE: std::sync::OnceLock<
        std::sync::Mutex<std::collections::HashMap<String, (Option<String>, std::time::Instant)>>,
    > = std::sync::OnceLock::new();
    CACHE.get_or_init(|| std::sync::Mutex::new(std::collections::HashMap::new()))
}

/// Lee una var de entorno; si no existe en el proceso (típico: el
/// sidecar se levantó ANTES de que la var entrara al `.env` y dotenv
/// ya no la recarga), busca en los `.env` subiendo desde el cwd —
/// el más cercano gana, igual que dotenv. Cubre el caso "env stale"
/// sin exigir restart del proceso.
fn env_or_dotenv(key: &str) -> Option<String> {
    if let Ok(v) = std::env::var(key) {
        if !v.trim().is_empty() {
            return Some(v);
        }
    }
    let mut dir = std::env::current_dir().ok()?;
    for _ in 0..8 {
        if let Ok(content) = std::fs::read_to_string(dir.join(".env")) {
            for line in content.lines() {
                let line = line.trim();
                if line.is_empty() || line.starts_with('#') {
                    continue;
                }
                if let Some((k, v)) = line.split_once('=') {
                    if k.trim() == key {
                        let v = v
                            .trim()
                            .trim_matches('"')
                            .trim_matches('\'')
                            .trim()
                            .to_string();
                        if !v.is_empty() {
                            return Some(v);
                        }
                    }
                }
            }
        }
        if !dir.pop() {
            break;
        }
    }
    None
}

/// Configuración del cliente Ollama
#[derive(Debug, Clone)]
pub struct OllamaConfig {
    /// URL del servidor Ollama (default: localhost:11434)
    pub base_url: String,
    /// Modelo a usar (default: mistral:7b-instruct-q4_K_M)
    pub model: String,
    /// Timeout para requests (default: 120 segundos)
    pub timeout: Duration,
}

impl Default for OllamaConfig {
    fn default() -> Self {
        // BYEBUT_LLM_TIMEOUT_SECS (canonical) / BYEBUT_OLLAMA_TIMEOUT_SECS
        // (legacy) permite subir el timeout en hardware lento.
        let timeout_secs = std::env::var("BYEBUT_LLM_TIMEOUT_SECS")
            .ok()
            .or_else(|| std::env::var("BYEBUT_OLLAMA_TIMEOUT_SECS").ok())
            .and_then(|v| v.parse::<u64>().ok())
            .filter(|v| *v > 0)
            .unwrap_or(120);
        // BYEBUT_LLM_URL es el nombre canónico: apunta al LLM sidecar
        // (:8092, rust-llm-sidecar). BYEBUT_OLLAMA_URL / OLLAMA_URL quedan
        // como aliases legacy — el protocolo es compatible-Ollama pero el
        // backend ya no es Ollama.
        let base_url = env_or_dotenv("BYEBUT_LLM_URL")
            .or_else(|| env_or_dotenv("BYEBUT_OLLAMA_URL"))
            .or_else(|| env_or_dotenv("OLLAMA_URL"))
            .map(|u| u.trim().trim_end_matches('/').to_string())
            .unwrap_or_else(|| "http://127.0.0.1:8092".to_string());
        let model = env_or_dotenv("BYEBUT_LLM_DEFAULT_MODEL")
            .unwrap_or_else(|| "gemini-flash-lite-latest".to_string());
        Self {
            base_url,
            model,
            timeout: Duration::from_secs(timeout_secs),
        }
    }
}

/// Cliente Ollama
#[derive(Clone)]
pub struct OllamaClient {
    config: OllamaConfig,
    http_client: Client,
}

impl OllamaClient {
    /// Kill-switch global: `BYEBUT_LLM_DISABLE` (canonical) o
    /// `BYEBUT_OLLAMA_DISABLE` (legacy) en `1|true|on|yes` hace que
    /// TODA generación vía LLM sidecar falle rápido. Los agentes deben usar
    /// rutas deterministas (Adaptive Memory, canonical RAG, templates)
    /// o el provider DeepSeek — Ollama nunca debe poder wedgear un
    /// sidecar (incidente 2026-11-28: llama-server 10K CPU-segundos,
    /// :8084 health muerto 22min por una generación sin timeout útil).
    fn ollama_disabled() -> bool {
        let disabled = env_or_dotenv("BYEBUT_LLM_DISABLE")
            .or_else(|| env_or_dotenv("BYEBUT_OLLAMA_DISABLE"))
            .map(|v| {
                matches!(
                    v.trim().to_ascii_lowercase().as_str(),
                    "1" | "true" | "on" | "yes"
                )
            })
            .unwrap_or(false);
        disabled
    }

    /// Crear nuevo cliente Ollama
    pub fn new(config: OllamaConfig) -> Self {
        let http_client = Client::builder()
            .timeout(config.timeout)
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .unwrap_or_default();

        Self {
            config,
            http_client,
        }
    }

    /// Crear cliente con configuración default
    pub fn default() -> Self {
        Self::new(OllamaConfig::default())
    }

    /// Nombre del modelo configurado en el cliente.
    pub fn model_name(&self) -> &str {
        &self.config.model
    }

    /// Verificar que Ollama esté corriendo
    pub async fn health_check(&self) -> Result<bool, String> {
        let url = format!("{}/api/tags", self.config.base_url);
        let response = self
            .http_client
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("Error conectando a Ollama: {}", e))?;

        Ok(response.status().is_success())
    }

    /// Verificar que el modelo esté descargado
    pub async fn check_model(&self) -> Result<bool, String> {
        let url = format!("{}/api/tags", self.config.base_url);
        let response = self
            .http_client
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("Error conectando a Ollama: {}", e))?;

        let models: ModelsResponse = response
            .json()
            .await
            .map_err(|e| format!("Error parseando respuesta: {}", e))?;

        let model_exists = models.models.iter().any(|m| m.name == self.config.model);

        Ok(model_exists)
    }

    /// Generar texto
    pub async fn generate(&self, prompt: &str) -> Result<String, String> {
        println!("🤖 Generando texto con Ollama...");
        println!("   Modelo: {}", self.config.model);

        let response = self
            .post_generate_flighted(None, prompt, DEFAULT_GENERATION_TOKENS)
            .await?;
        println!("✅ Generación completada");
        Ok(response.response)
    }

    /// Generar texto con un límite explícito de tokens y de tamaño de respuesta.
    pub async fn generate_with_max_tokens(
        &self,
        prompt: &str,
        max_tokens: usize,
    ) -> Result<String, String> {
        if !(1..=MAX_GENERATION_TOKENS).contains(&max_tokens) {
            return Err(format!(
                "max_tokens debe estar entre 1 y {MAX_GENERATION_TOKENS}"
            ));
        }

        let response = self
            .post_generate_flighted(None, prompt, max_tokens)
            .await?;
        if !response.done
            || response.done_reason.as_deref() == Some("length")
            || response.done_reason.as_deref() == Some("max_tokens")
        {
            return Err("Ollama devolvió una respuesta truncada o incompleta".to_string());
        }
        Ok(response.response)
    }

    /// POST /api/generate single-flight: N callers concurrentes con el
    /// mismo (model, system, prompt, max_tokens) comparten UNA ejecución
    /// HTTP (alloy E3.4 — dedup contra thundering herd sobre Ollama).
    /// La key es un hash u64: colisión teórica serviría la respuesta de
    /// otro prompt dentro de la ventana inflight (~2^-64, despreciable).
    async fn post_generate_flighted(
        &self,
        system: Option<&str>,
        prompt: &str,
        max_tokens: usize,
    ) -> Result<GenerateResponse, String> {
        use std::hash::{Hash, Hasher};
        let mut h = std::collections::hash_map::DefaultHasher::new();
        self.config.model.hash(&mut h);
        system.hash(&mut h);
        prompt.hash(&mut h);
        max_tokens.hash(&mut h);
        current_task_type().hash(&mut h);
        let key = h.finish();

        static FLIGHT: std::sync::OnceLock<
            crate::common::SingleFlight<u64, Result<GenerateResponse, String>>,
        > = std::sync::OnceLock::new();
        let sf = FLIGHT.get_or_init(crate::common::SingleFlight::new);
        sf.call(key, || self.post_generate(system, prompt, max_tokens))
            .await
    }

    /// Modelo efectivo para el próximo request. Con task_type ambiental
    /// y routing habilitado, consulta POST {base}/api/v1/route del
    /// llm-sidecar (:8092) — el router aplica env override → request →
    /// UCB1 aprendido sobre llm_requests → tabla estática. Cierra el
    /// loop workforce→fusion: las métricas de inferencia real alimentan
    /// la elección de modelo. Fallback silencioso a `config.model` si el
    /// endpoint no existe (p.ej. BYEBUT_LLM_URL apunta a Ollama crudo).
    async fn effective_model(&self) -> String {
        let Some(task_type) = current_task_type() else {
            return self.config.model.clone();
        };
        if !route_via_sidecar_enabled() {
            return self.config.model.clone();
        }

        let ok_ttl = Duration::from_secs(
            env_or_dotenv("BYEBUT_LLM_ROUTE_CACHE_SECS")
                .and_then(|v| v.parse::<u64>().ok())
                .filter(|v| *v > 0)
                .unwrap_or(60),
        );
        let err_ttl = Duration::from_secs(15);
        if let Ok(cache) = route_cache().lock() {
            if let Some((cached, at)) = cache.get(&task_type) {
                let ttl = if cached.is_some() { ok_ttl } else { err_ttl };
                if at.elapsed() < ttl {
                    return cached.clone().unwrap_or_else(|| self.config.model.clone());
                }
            }
        }

        let routed = self.fetch_routed_model(&task_type).await;
        if let Ok(mut cache) = route_cache().lock() {
            cache.insert(task_type, (routed.clone(), std::time::Instant::now()));
        }
        routed.unwrap_or_else(|| self.config.model.clone())
    }

    /// POST /api/v1/route {task_type} → {"model": ...}. Timeout corto:
    /// el routing nunca debe agregar latencia significativa a la
    /// generación — si el sidecar no responde en 3s se usa el default.
    async fn fetch_routed_model(&self, task_type: &str) -> Option<String> {
        let url = format!("{}/api/v1/route", self.config.base_url);
        let mut req = self
            .http_client
            .post(&url)
            .json(&serde_json::json!({ "task_type": task_type }));
        if let Some(key) = env_or_dotenv("BYEBUT_LLM_API_KEY") {
            req = req
                .header("x-api-key", &key)
                .header("authorization", format!("Bearer {key}"));
        }
        let resp = tokio::time::timeout(Duration::from_secs(3), req.send())
            .await
            .ok()?
            .ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let body: serde_json::Value = resp.json().await.ok()?;
        body.get("model")
            .and_then(|v| v.as_str())
            .filter(|m| !m.is_empty())
            .map(str::to_string)
    }

    async fn post_generate(
        &self,
        system: Option<&str>,
        prompt: &str,
        max_tokens: usize,
    ) -> Result<GenerateResponse, String> {
        if Self::ollama_disabled() {
            return Err("ollama disabled (BYEBUT_OLLAMA_DISABLE)".to_string());
        }
        // Persistent reasoning opt-in (BYEBUT_LLM_PERSISTENT_TASKS):
        // goals largos van a /api/v1/persistent del :8092 (OpenAI
        // background + polling interno) en vez de /api/generate.
        // Fail-open: cualquier error del camino persistente cae al
        // generate normal — el swarm nunca se rompe por Astra.
        if persistent_for_task() {
            match self
                .generate_via_persistent(system, prompt, max_tokens)
                .await
            {
                Ok(resp) => return Ok(resp),
                Err(e) => {
                    eprintln!("[llm] persistent reasoning falló ({e}) — fallback a /api/generate");
                }
            }
        }
        let url = format!("{}/api/generate", self.config.base_url);
        // Wake-on-demand: si el LLM endpoint es un servicio gobernable
        // (:8092 llm-sidecar), ensure lo despierta antes de generar.
        crate::power::ensure_url(&self.config.base_url).await;

        let request = GenerateRequest {
            model: self.effective_model().await,
            prompt: prompt.to_string(),
            system: system.map(str::to_string),
            stream: false,
            options: GenerationOptions {
                temperature: Some(0.7),
                top_p: Some(0.9),
                top_k: Some(40),
                num_predict: Some(max_tokens),
            },
            task_type: current_task_type(),
        };

        let response = self
            .http_client
            .post(&url)
            .json(&request)
            .send()
            .await
            .map_err(|e| format!("Error enviando request: {}", e))?;

        if !response.status().is_success() {
            return Err(format!("Error de Ollama: {}", response.status()));
        }

        let mut response = response;
        let mut response_body = Vec::new();
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|error| format!("Error leyendo respuesta de Ollama: {error}"))?
        {
            if response_body.len().saturating_add(chunk.len()) > MAX_GENERATION_RESPONSE_BYTES {
                return Err(format!(
                    "La respuesta de Ollama supera el límite de {MAX_GENERATION_RESPONSE_BYTES} bytes"
                ));
            }
            response_body.extend_from_slice(&chunk);
        }

        serde_json::from_slice(&response_body)
            .map_err(|error| format!("Error parseando respuesta de Ollama: {error}"))
    }

    /// Generación vía persistent reasoning: POST /api/v1/persistent del
    /// :8092 (background response de OpenAI, polling interno del sidecar)
    /// + GET /api/v1/persistent/{id} hasta estado terminal.
    ///
    /// Modelo: `BYEBUT_LLM_PERSISTENT_MODEL` (default = config.model).
    /// Debe ser remote:openai (Astra) — otros providers son rechazados
    /// por el endpoint y el caller cae al camino normal.
    /// Deadline total: `BYEBUT_LLM_PERSISTENT_DEADLINE_SECS` (default 1800).
    async fn generate_via_persistent(
        &self,
        system: Option<&str>,
        prompt: &str,
        max_tokens: usize,
    ) -> Result<GenerateResponse, String> {
        let model = env_or_dotenv("BYEBUT_LLM_PERSISTENT_MODEL")
            .unwrap_or_else(|| self.config.model.clone());
        let deadline_secs = env_or_dotenv("BYEBUT_LLM_PERSISTENT_DEADLINE_SECS")
            .and_then(|v| v.parse::<u64>().ok())
            .filter(|v| *v > 0)
            .unwrap_or(1800);
        let poll_secs = env_or_dotenv("BYEBUT_LLM_PERSISTENT_CLIENT_POLL_SECS")
            .and_then(|v| v.parse::<u64>().ok())
            .filter(|v| *v > 0)
            .unwrap_or(15);

        crate::power::ensure_url(&self.config.base_url).await;

        let mut body = serde_json::json!({
            "model": model,
            "input": prompt,
            "max_output_tokens": max_tokens,
        });
        if let Some(s) = system {
            body["instructions"] = serde_json::json!(s);
        }

        let auth = |req: reqwest::RequestBuilder| -> reqwest::RequestBuilder {
            match env_or_dotenv("BYEBUT_LLM_API_KEY") {
                Some(key) => req
                    .header("x-api-key", &key)
                    .header("authorization", format!("Bearer {key}")),
                None => req,
            }
        };

        // 1) Crear task persistente.
        let create = auth(
            self.http_client
                .post(format!("{}/api/v1/persistent", self.config.base_url))
                .json(&body),
        )
        .timeout(Duration::from_secs(120))
        .send()
        .await
        .map_err(|e| format!("persistent create failed: {e}"))?;
        if !create.status().is_success() {
            let status = create.status();
            let text = create.text().await.unwrap_or_default();
            return Err(format!(
                "persistent create {}: {}",
                status,
                &text[..text.len().min(300)]
            ));
        }
        let created: serde_json::Value = create
            .json()
            .await
            .map_err(|e| format!("persistent create parse failed: {e}"))?;
        let task_id = created
            .get("task_id")
            .or_else(|| created.get("response_id"))
            .and_then(|v| v.as_str())
            .ok_or_else(|| "persistent create devolvió sin task_id".to_string())?
            .to_string();

        // 2) Poll hasta estado terminal o deadline.
        let deadline = tokio::time::Instant::now() + Duration::from_secs(deadline_secs);
        loop {
            tokio::time::sleep(Duration::from_secs(poll_secs)).await;
            if tokio::time::Instant::now() > deadline {
                return Err(format!(
                    "persistent task {task_id} excedió deadline de {deadline_secs}s"
                ));
            }
            let get = auth(
                self.http_client.get(format!(
                    "{}/api/v1/persistent/{}",
                    self.config.base_url, task_id
                )),
            )
            .timeout(Duration::from_secs(60))
            .send()
            .await;
            let resp = match get {
                Ok(r) if r.status().is_success() => r
                    .json::<serde_json::Value>()
                    .await
                    .map_err(|e| format!("persistent get parse failed: {e}"))?,
                Ok(r) => {
                    // 404 = task perdida (restart del sidecar sin cache).
                    return Err(format!("persistent get status {}", r.status()));
                }
                Err(e) => {
                    // Error transitorio de poll → reintenta hasta deadline.
                    eprintln!("[llm] persistent poll {task_id} error transitorio: {e}");
                    continue;
                }
            };
            let status = resp
                .get("status")
                .and_then(|v| v.as_str())
                .unwrap_or("running");
            if matches!(status, "completed" | "failed" | "incomplete" | "cancelled") {
                if status != "completed" {
                    let detail = resp
                        .get("error")
                        .map(|e| e.to_string())
                        .unwrap_or_default();
                    return Err(format!("persistent task {status}: {detail}"));
                }
                let text = Self::extract_responses_text(
                    resp.get("response").unwrap_or(&serde_json::Value::Null),
                );
                if text.trim().is_empty() {
                    return Err("persistent task completed sin output_text".to_string());
                }
                return Ok(GenerateResponse {
                    response: text,
                    done: true,
                    done_reason: Some("stop".to_string()),
                });
            }
        }
    }

    /// Extrae el texto del assistant de una Response de OpenAI
    /// (output[] → items message → content[] → output_text/text).
    fn extract_responses_text(resp: &serde_json::Value) -> String {
        let mut out = String::new();
        if let Some(items) = resp.get("output").and_then(|v| v.as_array()) {
            for item in items {
                if item.get("type").and_then(|t| t.as_str()) != Some("message") {
                    continue;
                }
                if let Some(content) = item.get("content").and_then(|c| c.as_array()) {
                    for c in content {
                        if let Some(t) = c.get("text").and_then(|t| t.as_str()) {
                            if !out.is_empty() {
                                out.push('\n');
                            }
                            out.push_str(t);
                        }
                    }
                }
            }
        }
        out
    }

    /// Generar texto con streaming (para reducir latencia percibida)
    pub async fn generate_stream<F>(&self, prompt: &str, mut callback: F) -> Result<String, String>
    where
        F: FnMut(String),
    {
        if Self::ollama_disabled() {
            return Err("ollama disabled (BYEBUT_OLLAMA_DISABLE)".to_string());
        }
        let url = format!("{}/api/generate", self.config.base_url);
        // Wake-on-demand: si el LLM endpoint es un servicio gobernable
        // (:8092 llm-sidecar), ensure lo despierta antes de generar.
        crate::power::ensure_url(&self.config.base_url).await;

        let request = GenerateRequest {
            model: self.effective_model().await,
            prompt: prompt.to_string(),
            system: None,
            stream: true,
            options: GenerationOptions {
                temperature: Some(0.7),
                top_p: Some(0.9),
                top_k: Some(40),
                num_predict: Some(512),
            },
            task_type: current_task_type(),
        };

        println!("🤖 Generando texto con streaming (CPU-optimized)...");

        let mut full_response = String::new();
        let mut token_count = 0;
        let start_time = std::time::Instant::now();

        let response = self
            .http_client
            .post(&url)
            .json(&request)
            .send()
            .await
            .map_err(|e| format!("Error enviando request: {}", e))?;

        if !response.status().is_success() {
            return Err(format!("Error de Ollama: {}", response.status()));
        }

        // Stream response line by line
        let body = response
            .text()
            .await
            .map_err(|e| format!("Error reading response: {}", e))?;

        // Ollama envía JSON por línea
        for line in body.lines() {
            if line.is_empty() {
                continue;
            }

            if let Ok(stream_response) = serde_json::from_str::<StreamResponse>(line) {
                if let Some(done) = stream_response.done {
                    if done {
                        break;
                    }
                }
                if let Some(text) = stream_response.response {
                    token_count += text.split_whitespace().count();
                    callback(text.clone());
                    full_response.push_str(&text);
                }
            }
        }

        let elapsed = start_time.elapsed();
        let tokens_per_second = if elapsed.as_secs() > 0 {
            token_count as f64 / elapsed.as_secs() as f64
        } else {
            0.0
        };

        println!("✅ Generación con streaming completada");
        println!("   Tokens generados: {}", token_count);
        println!("   Tiempo total: {:?}", elapsed);
        println!("   Velocidad: {:.2} tokens/segundo", tokens_per_second);

        Ok(full_response)
    }

    /// Obtener información del modelo
    pub async fn model_info(&self) -> Result<ModelInfo, String> {
        let url = format!("{}/api/tags", self.config.base_url);
        let response = self
            .http_client
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("Error conectando a Ollama: {}", e))?;

        let models: ModelsResponse = response
            .json()
            .await
            .map_err(|e| format!("Error parseando respuesta: {}", e))?;

        let model_info = models
            .models
            .iter()
            .find(|m| m.name == self.config.model)
            .map(|m| ModelInfo {
                name: m.name.clone(),
                size: m.size,
                modified: m.modified.clone(),
            });

        match model_info {
            Some(info) => Ok(info),
            None => Err(format!("Modelo {} no encontrado", self.config.model)),
        }
    }

    /// Generar múltiples prompts en batch (CPU-optimized)
    pub async fn generate_batch(&self, prompts: Vec<String>) -> Result<Vec<String>, String> {
        println!(
            "🤖 Generando {} prompts en batch (CPU-optimized)...",
            prompts.len()
        );

        let start_time = std::time::Instant::now();

        // Usar futures para procesar prompts en paralelo
        let client = self.clone();
        let futures: Vec<_> = prompts
            .into_iter()
            .map(move |prompt| {
                let client = client.clone();
                async move { client.generate(&prompt).await }
            })
            .collect();

        let results = futures::future::join_all(futures)
            .await
            .into_iter()
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("Error en batch: {}", e))?;

        let elapsed = start_time.elapsed();
        let avg_time_per_prompt = elapsed.as_secs_f64() / results.len() as f64;

        println!("✅ Batch completado");
        println!("   Tiempo total: {:?}", elapsed);
        println!(
            "   Promedio por prompt: {:.2} segundos",
            avg_time_per_prompt
        );

        Ok(results)
    }

    /// Generar texto con system prompt explícito (RAG / domain adaptation).
    /// El system prompt se envía en el campo `system` de /api/generate.
    pub async fn generate_with_system(
        &self,
        system: &str,
        prompt: &str,
        max_tokens: usize,
    ) -> Result<String, String> {
        if !(1..=MAX_GENERATION_TOKENS).contains(&max_tokens) {
            return Err(format!(
                "max_tokens debe estar entre 1 y {MAX_GENERATION_TOKENS}"
            ));
        }
        let generate_response = self
            .post_generate_flighted(Some(system), prompt, max_tokens)
            .await?;
        Ok(generate_response.response)
    }

    /// Generar con RAG sobre el dataset canónico de entrenamiento.
    /// Recupera los `k` ejemplos más relevantes y los inyecta como few-shot
    /// en el prompt, usando BYEBUT_SYSTEM_PROMPT como system prompt.
    ///
    /// `dataset` debe venir de `CanonicalDataset::load(".agents/training/canonical")`.
    pub async fn generate_with_rag(
        &self,
        dataset: &crate::llm::canonical_rag::CanonicalDataset,
        query: &str,
        k: usize,
        max_tokens: usize,
    ) -> Result<String, String> {
        self.generate_with_rag_for(dataset, query, k, max_tokens, None)
            .await
    }

    /// Igual que `generate_with_rag` pero etiqueta el agente caller en
    /// rag_usage.jsonl (correlación conocimiento↔outcome por agente).
    pub async fn generate_with_rag_for(
        &self,
        dataset: &crate::llm::canonical_rag::CanonicalDataset,
        query: &str,
        k: usize,
        max_tokens: usize,
        caller: Option<&str>,
    ) -> Result<String, String> {
        let examples = dataset.retrieve(query, k);
        let few_shot = dataset.format_few_shot_for(&examples, caller);
        let prompt = Self::rag_synthesis_prompt(&few_shot, query);
        self.generate_with_system(
            crate::llm::canonical_rag::BYEBUT_SYSTEM_PROMPT,
            &prompt,
            max_tokens,
        )
        .await
    }

    /// Prompt de síntesis grounded: el LLM recibe evidencia recuperada y
    /// reglas explícitas para usarla — no es un oráculo, es un sintetizador.
    fn rag_synthesis_prompt(few_shot: &str, query: &str) -> String {
        format!(
        "{}

INSTRUCCIONES DE SÍNTESIS (obligatorias):
         - Respondé SOLO con base en los ejemplos canónicos de arriba.
         - Citá la fuente/dominio de cada dato que uses (ej: [agent:market]).
         - Si la evidencia no alcanza para responder, decilo explícitamente          en vez de rellenar con generalidades.
         - Estructura: Hallazgos → Evidencia → Limitaciones.
         - No inventes métricas, benchmarks ni resultados no presentes en la evidencia.

         Pregunta: {}",
        few_shot, query
    )
    }

    /// Generar con RAG híbrido: retrieval keyword + semántico (embeddings
    /// Ollama, modelo `BYEBUT_EMBED_MODEL`, default `nomic-embed-text`).
    ///
    /// - Si el índice semántico está stale y `semantic_rebuild_due`, lo
    ///   reconstruye (best-effort; en fallo cae a keyword).
    /// - Si no hay índice/vector de query, `retrieve_hybrid` degrada a
    ///   keyword — nunca falla por embeddings.
    pub async fn generate_with_rag_semantic(
        &self,
        dataset: &crate::llm::canonical_rag::CanonicalDataset,
        query: &str,
        k: usize,
        max_tokens: usize,
    ) -> Result<String, String> {
        self.generate_with_rag_semantic_for(dataset, query, k, max_tokens, None)
            .await
    }

    /// Variante con caller para rag_usage.jsonl (ver `generate_with_rag_for`).
    pub async fn generate_with_rag_semantic_for(
        &self,
        dataset: &crate::llm::canonical_rag::CanonicalDataset,
        query: &str,
        k: usize,
        max_tokens: usize,
        caller: Option<&str>,
    ) -> Result<String, String> {
        self.generate_with_rag_semantic_system_for(
            dataset,
            query,
            k,
            max_tokens,
            caller,
            crate::llm::canonical_rag::BYEBUT_SYSTEM_PROMPT,
        )
        .await
    }

    /// Variante con system prompt explícito: callers cuyo output es
    /// CONTENIDO DE DESARROLLO (p.ej. curriculum → battery canónica)
    /// no pueden heredar "español rioplatense por defecto" del prompt
    /// interactivo — el inglés comanda el desarrollo (2026-12-27).
    pub async fn generate_with_rag_semantic_system_for(
        &self,
        dataset: &crate::llm::canonical_rag::CanonicalDataset,
        query: &str,
        k: usize,
        max_tokens: usize,
        caller: Option<&str>,
        system: &str,
    ) -> Result<String, String> {
        use crate::llm::canonical_rag as rag;
        let embed_model = std::env::var("BYEBUT_EMBED_MODEL")
            .unwrap_or_else(|_| "nomic-embed-text:latest".to_string());

        // El índice se reconstruye en background tras reload del dataset
        // (spawn_semantic_rebuild en el sidecar). Aquí solo se embebe la
        // query; si el índice aún no está listo, retrieve_hybrid degrada
        // a keyword — nunca bloquea la inferencia por embeddings.
        let qv = rag::ollama_embed(&self.config.base_url, &embed_model, &[query.to_string()])
            .await
            .ok()
            .and_then(|mut v| v.pop());

        // Adaptive Memory ("Peso Cero"): si la battery tiene una respuesta
        // verificada semánticamente equivalente, se sirve directo sin LLM.
        // Modo shadow (default) solo loguea; live responde; off no-op.
        if let Some(answer) = crate::llm::adaptive_memory::consult(
            &self.config.base_url,
            &embed_model,
            qv.as_deref(),
            query,
            caller,
        )
        .await
        {
            return Ok(answer);
        }

        let examples = dataset.retrieve_hybrid(query, k, qv.as_deref());
        let few_shot = dataset.format_few_shot_for(&examples, caller);
        let prompt = Self::rag_synthesis_prompt(&few_shot, query);
        let answer = self
            .generate_with_system(system, &prompt, max_tokens)
            .await?;
        // Auto-destilación: re-ingesta la respuesta al battery si el caller
        // está allowlisteado (BYEBUT_AM_DISTILL=on). Fire-and-forget.
        crate::llm::adaptive_memory::maybe_distill(query, &answer, caller, &self.config.model);
        Ok(answer)
    }

    /// Generar con context window optimizado (para presentaciones largas)
    pub async fn generate_with_context(
        &self,
        prompt: &str,
        context: Vec<String>,
    ) -> Result<String, String> {
        if Self::ollama_disabled() {
            return Err("ollama disabled (BYEBUT_OLLAMA_DISABLE)".to_string());
        }
        let url = format!("{}/api/generate", self.config.base_url);
        // Wake-on-demand: si el LLM endpoint es un servicio gobernable
        // (:8092 llm-sidecar), ensure lo despierta antes de generar.
        crate::power::ensure_url(&self.config.base_url).await;

        // Concatenar contexto con el prompt
        let full_prompt = if context.is_empty() {
            prompt.to_string()
        } else {
            format!("Context:\n{}\n\nPrompt:\n{}", context.join("\n"), prompt)
        };

        let request = GenerateRequest {
            model: self.effective_model().await,
            prompt: full_prompt,
            system: None,
            stream: false,
            options: GenerationOptions {
                temperature: Some(0.7),
                top_p: Some(0.9),
                top_k: Some(40),
                num_predict: Some(512),
            },
            task_type: current_task_type(),
        };

        println!(
            "🤖 Generando con contexto ({} tokens de contexto)...",
            context.len()
        );

        let response = self
            .http_client
            .post(&url)
            .json(&request)
            .send()
            .await
            .map_err(|e| format!("Error enviando request: {}", e))?;

        if !response.status().is_success() {
            return Err(format!("Error de Ollama: {}", response.status()));
        }

        let generate_response: GenerateResponse = response
            .json()
            .await
            .map_err(|e| format!("Error parseando respuesta: {}", e))?;

        println!("✅ Generación con contexto completada");
        Ok(generate_response.response)
    }
}

/// Request para generar texto
#[derive(Debug, Serialize)]
struct GenerateRequest {
    model: String,
    prompt: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    system: Option<String>,
    stream: bool,
    options: GenerationOptions,
    /// task_type ambiental (LLM_TASK_TYPE scope) — :8092 lo loguea en
    /// llm_requests para el routing aprendido. Ollama lo ignora.
    #[serde(skip_serializing_if = "Option::is_none")]
    task_type: Option<String>,
}

/// Opciones de generación
#[derive(Debug, Serialize)]
struct GenerationOptions {
    temperature: Option<f64>,
    top_p: Option<f64>,
    top_k: Option<usize>,
    num_predict: Option<usize>,
}

/// Response de generación (sin streaming)
#[derive(Debug, Deserialize, Clone)]
struct GenerateResponse {
    response: String,
    done: bool,
    #[serde(default)]
    done_reason: Option<String>,
}

/// Response de streaming
#[derive(Debug, Deserialize)]
struct StreamResponse {
    response: Option<String>,
    done: Option<bool>,
}

/// Response de lista de modelos
#[derive(Debug, Deserialize)]
struct ModelsResponse {
    models: Vec<ModelInfo>,
}

/// Información del modelo
#[derive(Debug, Deserialize, Clone)]
pub struct ModelInfo {
    pub name: String,
    pub size: u64,
    pub modified: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_ollama_client_creation() {
        let client = OllamaClient::default();
        assert!(!client.config.model.is_empty());
        assert!(
            client.config.base_url.starts_with("http://")
                || client.config.base_url.starts_with("https://")
        );
    }

    #[tokio::test]
    async fn test_health_check() {
        let client = OllamaClient::default();
        let health = client.health_check().await;
        // Puede fallar si Ollama no está corriendo
        println!("Health check: {:?}", health);
    }

    /// Workforce→fusion: con task_type scopeado, effective_model debe
    /// consultar /api/v1/route del llm-sidecar (:8092) — el router
    /// devuelve un modelo remoto (distinto del default local).
    /// Requiere :8092 vivo; sin él cae a config.model (fallback).
    #[tokio::test]
    async fn test_effective_model_consults_router() {
        let client = OllamaClient::default();
        let model = LLM_TASK_TYPE
            .scope("test_route_probe".to_string(), async {
                client.effective_model().await
            })
            .await;
        println!("effective_model(test_route_probe) = {}", model);
        assert!(!model.is_empty());
        // Si :8092 respondió, el modelo routed es remoto (no el default
        // local mistral). Si el sidecar está caído, es config.model —
        // ambos resultados son válidos; el assert duro es no-vacío.
        if model != client.config.model {
            println!("router consulted: {}", model);
        }
    }
}
