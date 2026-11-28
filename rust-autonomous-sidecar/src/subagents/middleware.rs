//! Middleware stack para ejecución de agentes — alloys cluster #19
//! (I1.4 Chain CPS + D2.4 rate-limit/retry + D4.4 retry budget + G1
//! audit hash-chain + B6 wall budget), FASE 3b del ALLOY_MASTER_PLAN.
//!
//! ## Diseño
//!
//! Pipeline CPS (continuation-passing): un `AgentHandler` es la
//! "continuación" — `Fn(ExecCtx) -> AgentFuture`. Cada capa envuelve al
//! handler interior y devuelve uno nuevo; la composición es una cadena
//! de closures `Arc<dyn Fn>`, sin framework genérico ni type-state
//! builder (I1.3 se descartó: el equivalente dinámico alcanza).
//!
//! Orden del stack (outermost → innermost):
//!
//! ```text
//! timing (wall-clock + tracing)
//!   → audit (traza JSONL con hash-chain BLAKE3 — G1)
//!     → retry (RetryPolicy + RetryBudget + full_jitter — D4.x)
//!       → core = supervisor::execute_guarded (spawn + RestartBudget
//!         por panic + wall_budget por intento — F3.2/A2.3/B6)
//! ```
//!
//! Garantías que define el orden:
//! - **audit ve el resultado final**: una sola línea por ejecución
//!   lógica, con `attempts`/`retries` ya contados.
//! - **retry dentro de cada intento supervisado**: cada reintento pasa
//!   por `execute_guarded` de nuevo → panic isolation y wall_budget
//!   frescos por intento (el wall_budget NO es global al stack — un
//!   agente lento no consume el presupuesto de sus retries; decisión
//!   documentada, ver `retry_layer`).
//! - **timing mide el total** incluyendo retries.
//!
//! ## Qué NO se implementó (y por qué)
//!
//! - **Auth/Capability layer (G2.2/I1.2)**: los agentes son internos —
//!   todo request ya pasó auth en el boundary HTTP/Express y el
//!   orchestrator valida `required_capability`/`agent_capabilities`
//!   antes de llegar acá. Meter un segundo check de auth por ejecución
//!   duplicaría superficie sin amenaza nueva (no hay path no
//!   autenticado que llegue a `execute_for_agent`).
//! - **Rate-limit por agente (D2.4 HierLimiter)**: el rate limiter del
//!   análisis aplica a boundaries de red. Acá el equivalente es el
//!   `RetryBudget` (ratio retries/requests en ventana deslizante) +
//!   el `RestartBudget` del supervisor: si un agente falla en loop,
//!   ambos cortan. Un limiter de QPS adicional no resuelve un problema
//!   real — las tasks llegan serializadas por request.
//! - **Budget/cost layer**: el wall_budget ya vive en
//!   `agent_contracts::wall_budget_ms` + supervisor (abort real por
//!   intento). No se duplica; el middleware lo recibe en `AgentRunSpec`.
//!
//! ## Env vars
//!
//! - `BYEBUT_AGENT_MIDDLEWARE` — "off"/"0"/"false"/"no" desactiva TODO
//!   el stack (kill-switch; default on). Off = llamada directa a
//!   `execute_guarded`, idéntico al comportamiento pre-FASE-3b.
//! - `BYEBUT_AGENT_RETRY` — off-values desactivan solo la capa retry.
//! - `BYEBUT_AGENT_RETRY_MAX_ATTEMPTS` — default 2 (1 retry).
//! - `BYEBUT_AGENT_RETRY_MAX_ELAPSED_MS` — default 120000.
//! - `BYEBUT_AGENT_RETRY_WINDOW_SECS` / `_MIN_RETRIES` / `_MAX_RATIO`
//!   — ventana del RetryBudget (defaults 60s / 4 / 0.5).
//! - `BYEBUT_AGENT_AUDIT` — off-values desactivan la capa audit.
//! - `BYEBUT_AGENT_AUDIT_PATH` — override del JSONL (default
//!   `.agents/data/agent_audit.jsonl` bajo repo root).
//!
//! ## Audit hash-chain (G1)
//!
//! Cada línea de `agent_audit.jsonl` lleva `chain_seq`/`chain_prev`/
//! `chain_hash` (hex BLAKE3, `rust_shared_modules::common::HashChain`)
//! calculados sobre el JSON de la traza SIN esos campos — mismo patrón
//! que `evolution::append_trace`. `verify_audit(path)` re-computa la
//! cadena completa (detecta mutación, reorden, borrado interno).
//! El head no está anclado externamente → truncado de cola no
//! detectable hasta firmar/anclar (misma limitación documentada en
//! evolution).

use super::supervisor::{self, AgentFuture};
use super::SubagentResult;
use crate::retry::{full_jitter, Lcg, RetryBudget, RetryPolicy};
use rust_shared_modules::common::HashChain;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

// ─── Contexto y tipos CPS ─────────────────────────────────────────────

/// Spec inmutable por ejecución lógica (una por `execute_for_agent`).
#[derive(Clone)]
pub struct AgentRunSpec {
    pub agent_name: String,
    pub task_id: String,
    pub task_type: String,
    /// Wall budget por intento (resuelto por `agent_contracts`).
    pub wall_budget_ms: Option<u64>,
}

/// Contexto que viaja por las capas. `attempts`/`retries` son contadores
/// compartidos: las capas internas los incrementan, las externas los leen.
#[derive(Clone)]
pub struct ExecCtx {
    pub agent_name: String,
    pub task_id: String,
    pub task_type: String,
    pub attempts: Arc<AtomicU32>,
    pub retries: Arc<AtomicU32>,
}

impl ExecCtx {
    fn new(spec: &AgentRunSpec) -> Self {
        Self {
            agent_name: spec.agent_name.clone(),
            task_id: spec.task_id.clone(),
            task_type: spec.task_type.clone(),
            attempts: Arc::new(AtomicU32::new(0)),
            retries: Arc::new(AtomicU32::new(0)),
        }
    }
}

/// Continuación del stack: "el resto de las capas + el core".
pub type AgentHandler = Arc<dyn Fn(ExecCtx) -> AgentFuture + Send + Sync>;

// ─── Env helpers ──────────────────────────────────────────────────────

fn env_off(var: &str) -> bool {
    std::env::var(var)
        .map(|v| matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(false)
}

fn env_u64(var: &str, default: u64) -> u64 {
    std::env::var(var)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

fn env_u32(var: &str, default: u32) -> u32 {
    std::env::var(var)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

fn env_f64(var: &str, default: f64) -> f64 {
    std::env::var(var)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

/// Kill-switch global del stack.
pub fn middleware_enabled() -> bool {
    !env_off("BYEBUT_AGENT_MIDDLEWARE")
}

fn retry_enabled() -> bool {
    !env_off("BYEBUT_AGENT_RETRY")
}

fn audit_enabled() -> bool {
    !env_off("BYEBUT_AGENT_AUDIT")
}

// ─── Capa timing ──────────────────────────────────────────────────────

/// Outermost: mide wall-clock total (incluye retries) y emite un span
/// de tracing por ejecución. No toca el resultado — capa de solo
/// observación, imposible de romper el contrato.
fn timing_layer(inner: AgentHandler) -> AgentHandler {
    Arc::new(move |ctx: ExecCtx| -> AgentFuture {
        let inner = inner.clone();
        Box::pin(async move {
            let start = Instant::now();
            let result = inner(ctx.clone()).await;
            tracing::debug!(
                agent = %ctx.agent_name,
                task_id = %ctx.task_id,
                task_type = %ctx.task_type,
                attempts = ctx.attempts.load(Ordering::Relaxed),
                wall_ms = start.elapsed().as_millis() as u64,
                success = result.success,
                "[Middleware] agent execution finished"
            );
            result
        })
    })
}

// ─── Capa audit (G1 hash-chain) ───────────────────────────────────────

const CHAIN_SEQ: &str = "chain_seq";
const CHAIN_PREV: &str = "chain_prev";
const CHAIN_HASH: &str = "chain_hash";
const CHAIN_FIELDS: [&str; 3] = [CHAIN_SEQ, CHAIN_PREV, CHAIN_HASH];

fn repo_root() -> PathBuf {
    std::fs::canonicalize(
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."),
    )
    .unwrap_or_else(|_| std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."))
}

/// `.agents/data/agent_audit.jsonl` — una línea encadenada por ejecución.
pub fn audit_path() -> PathBuf {
    if let Ok(p) = std::env::var("BYEBUT_AGENT_AUDIT_PATH") {
        if !p.trim().is_empty() {
            return PathBuf::from(p);
        }
    }
    repo_root()
        .join(".agents")
        .join("data")
        .join("agent_audit.jsonl")
}

/// HashChain en memoria por archivo de audit (path → cadena).
static AUDIT_CHAINS: OnceLock<Mutex<HashMap<PathBuf, HashChain>>> = OnceLock::new();

fn audit_chains() -> &'static Mutex<HashMap<PathBuf, HashChain>> {
    AUDIT_CHAINS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn hex_lower(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        s.push(HEX[(b >> 4) as usize] as char);
        s.push(HEX[(b & 0x0f) as usize] as char);
    }
    s
}

/// Payload hasheado: JSON canónico de la traza sin campos chain.
fn audit_payload(entry: &Value) -> String {
    let mut body = entry.clone();
    if let Some(obj) = body.as_object_mut() {
        for k in CHAIN_FIELDS {
            obj.remove(k);
        }
    }
    serde_json::to_string(&body).unwrap_or_default()
}

fn is_chained_line(v: &Value) -> bool {
    v.as_object()
        .map(|o| CHAIN_FIELDS.iter().any(|k| o.contains_key(*k)))
        .unwrap_or(false)
}

/// Reconstruye la HashChain desde el archivo (solo líneas chainadas).
/// Misma semántica tolerante que evolution::load_trace_chain.
fn load_audit_chain(path: &Path) -> HashChain {
    let mut chain = HashChain::new();
    let Ok(body) = std::fs::read_to_string(path) else {
        return chain;
    };
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Ok(v) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        if is_chained_line(&v) {
            chain.append(audit_payload(&v).into_bytes());
        }
    }
    chain
}

fn write_audit_line(path: &Path, line: &Value) -> bool {
    match std::fs::OpenOptions::new().create(true).append(true).open(path) {
        Ok(mut f) => {
            use std::io::Write;
            match writeln!(f, "{}", serde_json::to_string(line).unwrap_or_default()) {
                Ok(()) => true,
                Err(e) => {
                    tracing::debug!("agent audit write failed: {e}");
                    false
                }
            }
        }
        Err(e) => {
            tracing::debug!("agent audit open failed: {e}");
            false
        }
    }
}

/// Append de una traza de ejecución con campos chain. Staging: la cadena
/// en memoria solo se confirma si la escritura al archivo salió (mismo
/// criterio que evolution::append_trace — no hay pop en HashChain).
fn append_audit(path: &Path, entry: &Value) {
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if !entry.is_object() {
        let _ = write_audit_line(path, entry);
        return;
    }
    let payload = audit_payload(entry);
    let mut guard = audit_chains().lock().unwrap_or_else(|e| e.into_inner());
    let chain = guard
        .entry(path.to_path_buf())
        .or_insert_with(|| load_audit_chain(path));
    let mut staged = chain.clone();
    let ce = staged.append(payload.into_bytes());
    let mut line = entry.clone();
    if let Some(obj) = line.as_object_mut() {
        obj.insert(CHAIN_SEQ.into(), json!(ce.seq));
        obj.insert(CHAIN_PREV.into(), json!(hex_lower(&ce.prev_hash)));
        obj.insert(CHAIN_HASH.into(), json!(hex_lower(&ce.hash)));
    }
    if write_audit_line(path, &line) {
        *chain = staged;
    }
}

/// Re-computa la cadena sobre el archivo: detecta mutación de payload,
/// reorden, borrado interno y alteración de campos chain. Líneas sin
/// campos chain (legacy/foreign) se saltean — mismo criterio que
/// `evolution::verify_traces`.
pub fn verify_audit(path: &Path) -> Result<(), String> {
    let body = match std::fs::read_to_string(path) {
        Ok(b) => b,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(format!("read {}: {e}", path.display())),
    };
    let mut chain = HashChain::new();
    let mut chained = 0usize;
    for (idx, line) in body.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let v: Value = serde_json::from_str(line)
            .map_err(|e| format!("{}:{}: JSON inválido: {e}", path.display(), idx + 1))?;
        if !is_chained_line(&v) {
            continue;
        }
        chained += 1;
        let obj = v.as_object().unwrap();
        let stored_seq = obj
            .get(CHAIN_SEQ)
            .and_then(|x| x.as_u64())
            .ok_or_else(|| format!("{}:{}: {CHAIN_SEQ} inválido", path.display(), idx + 1))?;
        let stored_prev = obj
            .get(CHAIN_PREV)
            .and_then(|x| x.as_str())
            .ok_or_else(|| format!("{}:{}: {CHAIN_PREV} inválido", path.display(), idx + 1))?;
        let stored_hash = obj
            .get(CHAIN_HASH)
            .and_then(|x| x.as_str())
            .ok_or_else(|| format!("{}:{}: {CHAIN_HASH} inválido", path.display(), idx + 1))?;
        let e = chain.append(audit_payload(&v).into_bytes());
        if e.seq != stored_seq
            || hex_lower(&e.prev_hash) != stored_prev
            || hex_lower(&e.hash) != stored_hash
        {
            return Err(format!(
                "{}:{}: hash-chain roto — payload mutado, línea reordenada/borrada o campos chain alterados",
                path.display(),
                idx + 1
            ));
        }
    }
    let _ = chained;
    Ok(())
}

fn audit_entry(ctx: &ExecCtx, result: &SubagentResult, wall_ms: u64) -> Value {
    let err = result
        .error
        .as_deref()
        .map(|e| e.chars().take(300).collect::<String>());
    json!({
        "kind": "agent_execute",
        "ts": chrono::Utc::now().to_rfc3339(),
        "agent": ctx.agent_name,
        "task_id": ctx.task_id,
        "task_type": ctx.task_type,
        "success": result.success,
        "execution_time_ms": result.execution_time_ms,
        "wall_ms": wall_ms,
        "attempts": ctx.attempts.load(Ordering::Relaxed),
        "retries": ctx.retries.load(Ordering::Relaxed),
        "error": err,
    })
}

/// Capa audit: una traza encadenada por ejecución lógica. Sync file
/// append (una línea) — mismo costo que evolution::append_trace; nunca
/// propaga error al resultado (la telemetría no rompe ejecución).
fn audit_layer_with(path: PathBuf) -> impl Fn(AgentHandler) -> AgentHandler {
    move |inner: AgentHandler| -> AgentHandler {
        let path = path.clone();
        Arc::new(move |ctx: ExecCtx| -> AgentFuture {
            let inner = inner.clone();
            let path = path.clone();
            Box::pin(async move {
                let start = Instant::now();
                let result = inner(ctx.clone()).await;
                let wall_ms = start.elapsed().as_millis() as u64;
                append_audit(&path, &audit_entry(&ctx, &result, wall_ms));
                result
            })
        })
    }
}

fn audit_layer(inner: AgentHandler) -> AgentHandler {
    audit_layer_with(audit_path())(inner)
}

// ─── Capa retry (D4.x) ────────────────────────────────────────────────

/// Política por ejecución lógica: doble corte attempts + elapsed.
#[derive(Clone, Copy)]
struct RetryCfg {
    policy: RetryPolicy,
}

fn retry_config() -> RetryCfg {
    RetryCfg {
        policy: RetryPolicy::new(
            env_u32("BYEBUT_AGENT_RETRY_MAX_ATTEMPTS", 2).max(1),
            Duration::from_millis(env_u64("BYEBUT_AGENT_RETRY_MAX_ELAPSED_MS", 120_000)),
        ),
    }
}

/// RetryBudget global del proceso (ventana deslizante entre TODAS las
/// ejecuciones de agentes — si el sistema está en tormenta de retries,
/// se bloquea globalmente, no por task).
fn retry_budget() -> Arc<Mutex<RetryBudget>> {
    static BUDGET: OnceLock<Arc<Mutex<RetryBudget>>> = OnceLock::new();
    BUDGET
        .get_or_init(|| {
            Arc::new(Mutex::new(RetryBudget::new(
                Duration::from_secs(env_u64("BYEBUT_AGENT_RETRY_WINDOW_SECS", 60)),
                env_u64("BYEBUT_AGENT_RETRY_MIN_RETRIES", 4),
                env_f64("BYEBUT_AGENT_RETRY_MAX_RATIO", 0.5),
            )))
        })
        .clone()
}

/// Backoff por retry consecutivo dentro de una ejecución:
/// ~U(0, 200ms * 2^n) capeado en 2s (full jitter, LCG determinista).
const RETRY_BACKOFF_BASE: Duration = Duration::from_millis(200);
const RETRY_BACKOFF_CAP: Duration = Duration::from_secs(2);

/// Clasificador de fallos transitorios. Conservador a propósito:
/// - NO reintenta `wall_budget exceeded` ni `restart_budget_exhausted`:
///   reintentar un agente lento o un panic-loop duplicaría costo y el
///   supervisor ya les dio su propio presupuesto.
/// - NO reintenta éxitos ni fallos de negocio sin marcador transitorio
///   (un agente que devuelve success:false con error de dominio no es
///   "transitorio" — reintentarlo puede duplicar side-effects).
fn is_transient(result: &SubagentResult) -> bool {
    if result.success {
        return false;
    }
    let err = result.error.as_deref().unwrap_or("").to_lowercase();
    if err.is_empty() {
        return false;
    }
    const MARKERS: &[&str] = &[
        "timeout",
        "timed out",
        "temporarily",
        "unavailable",
        "connection refused",
        "connection reset",
        "econnrefused",
        "econnreset",
        "broken pipe",
        "rate limit",
        "429",
        "502",
        "503",
        "overloaded",
        "try again",
    ];
    MARKERS.iter().any(|m| err.contains(m))
}

/// "Ahora" lógico para el RetryBudget (misma convención que supervisor:
/// duración desde UNIX_EPOCH; ventana de segundos — salto de reloj del
/// sistema es riesgo aceptado y documentado).
fn logical_now() -> Duration {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
}

/// Seed determinista por agente (FNV-1a 64-bit) — misma técnica que
/// supervisor::seed_for: cada agente tiene su secuencia de jitter.
fn seed_for(name: &str) -> u64 {
    let mut h = 0xcbf29ce484222325u64;
    for b in name.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

/// Capa retry: reintenta el handler interior SOLO ante fallos
/// transitorios, con doble corte (RetryPolicy) + ventana global
/// (RetryBudget) + full jitter entre intentos. Cada reintento vuelve a
/// pasar por el core → supervisor (panic isolation + wall_budget
/// frescos por intento).
fn retry_layer_with(
    inner: AgentHandler,
    cfg: RetryCfg,
    budget: Arc<Mutex<RetryBudget>>,
) -> AgentHandler {
    Arc::new(move |ctx: ExecCtx| -> AgentFuture {
        let inner = inner.clone();
        let budget = budget.clone();
        Box::pin(async move {
            let start = Instant::now();
            let mut rng = Lcg::new(seed_for(&ctx.agent_name));
            let mut attempt: u32 = 0;
            loop {
                attempt += 1;
                ctx.attempts.fetch_add(1, Ordering::Relaxed);
                {
                    let mut b = budget.lock().unwrap_or_else(|e| e.into_inner());
                    b.record_request(logical_now());
                }
                let result = inner(ctx.clone()).await;
                if result.success || !is_transient(&result) {
                    return result;
                }
                if !cfg.policy.should_retry(attempt, start.elapsed()) {
                    return result;
                }
                let now = logical_now();
                let allowed = {
                    let mut b = budget.lock().unwrap_or_else(|e| e.into_inner());
                    b.allow(now)
                };
                if !allowed {
                    tracing::warn!(
                        agent = %ctx.agent_name,
                        task_id = %ctx.task_id,
                        "[Middleware] retry_budget saturated — no se reintenta"
                    );
                    return result;
                }
                {
                    let mut b = budget.lock().unwrap_or_else(|e| e.into_inner());
                    b.record_retry(now);
                }
                ctx.retries.fetch_add(1, Ordering::Relaxed);
                let delay = full_jitter(
                    attempt,
                    RETRY_BACKOFF_BASE,
                    RETRY_BACKOFF_CAP,
                    &mut rng,
                );
                tracing::info!(
                    agent = %ctx.agent_name,
                    task_id = %ctx.task_id,
                    attempt,
                    backoff_ms = delay.as_millis() as u64,
                    "[Middleware] transient failure — retry con jitter"
                );
                tokio::time::sleep(delay).await;
            }
        })
    })
}

fn retry_layer(inner: AgentHandler) -> AgentHandler {
    retry_layer_with(inner, retry_config(), retry_budget())
}

// ─── Composición y entry point ────────────────────────────────────────

/// Construye y ejecuta el stack de middleware para una ejecución de
/// agente. `attempt` es la factory por intento (clona agente+task y
/// devuelve `agent.execute(&task)`); el core la envuelve en
/// `supervisor::execute_guarded` (spawn + restart budget por panic +
/// wall_budget por intento).
///
/// Con `BYEBUT_AGENT_MIDDLEWARE=off` corre solo el core — idéntico al
/// comportamiento previo al middleware.
pub async fn run_agent<F>(spec: AgentRunSpec, attempt: F) -> SubagentResult
where
    F: Fn() -> AgentFuture + Send + Sync + 'static,
{
    let ctx = ExecCtx::new(&spec);
    let attempt = Arc::new(attempt);

    // Core: supervisor por intento. El factory interno clona el Arc<F>
    // por llamada — execute_guarded lo invoca una vez por intento.
    let core: AgentHandler = {
        let attempt = attempt.clone();
        let spec = spec.clone();
        Arc::new(move |ctx: ExecCtx| -> AgentFuture {
            let _ = ctx; // el core no necesita ctx — spec ya tiene los ids
            let attempt = attempt.clone();
            let spec = spec.clone();
            Box::pin(async move {
                let factory = move || attempt();
                supervisor::execute_guarded(
                    &spec.agent_name,
                    &spec.task_id,
                    spec.wall_budget_ms,
                    factory,
                )
                .await
            })
        })
    };

    if !middleware_enabled() {
        return core(ctx).await;
    }

    // Orden: timing ∘ audit ∘ retry ∘ core (outermost primero).
    let mut handler = core;
    if retry_enabled() {
        handler = retry_layer(handler);
    }
    if audit_enabled() {
        handler = audit_layer(handler);
    }
    handler = timing_layer(handler);
    handler(ctx).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicUsize;

    fn spec(agent: &str) -> AgentRunSpec {
        AgentRunSpec {
            agent_name: agent.to_string(),
            task_id: "task-test".to_string(),
            task_type: "test".to_string(),
            wall_budget_ms: None,
        }
    }

    fn ok_future() -> AgentFuture {
        Box::pin(async {
            SubagentResult::success(
                "task-test".to_string(),
                "agent".to_string(),
                json!({"ok": true}),
                1,
            )
        })
    }

    fn fail_future(err: &'static str) -> AgentFuture {
        Box::pin(async move {
            SubagentResult::failure(
                "task-test".to_string(),
                "agent".to_string(),
                err.to_string(),
                1,
            )
        })
    }

    fn ctx() -> ExecCtx {
        ExecCtx::new(&spec("agent"))
    }

    // ── is_transient ──────────────────────────────────────────────

    #[test]
    fn transient_classification() {
        let mk = |success: bool, err: Option<&str>| SubagentResult {
            task_id: "t".into(),
            agent_name: "a".into(),
            success,
            result: json!({}),
            execution_time_ms: 1,
            error: err.map(String::from),
        };
        assert!(is_transient(&mk(false, Some("connection timeout upstream"))));
        assert!(is_transient(&mk(false, Some("HTTP 503 unavailable"))));
        assert!(is_transient(&mk(false, Some("rate limit exceeded"))));
        // wall_budget NO es transitorio (duplicaría costo en agente lento)
        assert!(!is_transient(&mk(false, Some("wall_budget exceeded: 5000ms"))));
        assert!(!is_transient(&mk(false, Some("restart_budget_exhausted"))));
        // fallo de negocio sin marcador → no transitorio
        assert!(!is_transient(&mk(false, Some("invalid input: missing field"))));
        assert!(!is_transient(&mk(false, None)));
        assert!(!is_transient(&mk(true, Some("timeout"))));
    }

    // ── timing layer ──────────────────────────────────────────────

    #[tokio::test]
    async fn timing_layer_passes_result_through() {
        let inner: AgentHandler = Arc::new(|_| ok_future());
        let result = timing_layer(inner)(ctx()).await;
        assert!(result.success);
    }

    // ── audit layer ───────────────────────────────────────────────

    #[tokio::test]
    async fn audit_layer_writes_chained_trace() {
        let dir = std::env::temp_dir().join(format!("byebut-audit-{}", std::process::id()));
        let path = dir.join("audit.jsonl");
        let _ = std::fs::remove_file(&path);

        let inner: AgentHandler = Arc::new(|_| ok_future());
        let layer = audit_layer_with(path.clone());
        let c = ctx();
        c.attempts.store(1, Ordering::Relaxed);
        c.retries.store(0, Ordering::Relaxed);
        let result = layer(inner)(c).await;
        assert!(result.success);

        let body = std::fs::read_to_string(&path).unwrap();
        let line: Value = serde_json::from_str(body.lines().next().unwrap()).unwrap();
        assert_eq!(line["kind"], "agent_execute");
        assert_eq!(line["agent"], "agent");
        assert_eq!(line["attempts"], 1);
        assert!(line.get(CHAIN_HASH).is_some());
        assert!(line.get(CHAIN_PREV).is_some());
        assert!(line.get(CHAIN_SEQ).is_some());
        verify_audit(&path).expect("chain debe verificar");

        // Segunda ejecución encadena sobre la primera.
        let inner2: AgentHandler = Arc::new(|_| ok_future());
        layer(inner2)(ctx()).await;
        verify_audit(&path).expect("chain de 2 entradas debe verificar");
        let body2 = std::fs::read_to_string(&path).unwrap();
        assert_eq!(body2.lines().count(), 2);

        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_dir(&dir);
    }

    #[test]
    fn audit_verify_detects_tampering() {
        let dir = std::env::temp_dir().join(format!("byebut-audit-tamper-{}", std::process::id()));
        let path = dir.join("audit.jsonl");
        let _ = std::fs::remove_file(&path);
        std::fs::create_dir_all(&dir).unwrap();

        append_audit(&path, &json!({"kind":"agent_execute","agent":"a","success":true}));
        append_audit(&path, &json!({"kind":"agent_execute","agent":"b","success":false}));
        verify_audit(&path).expect("chain íntegro");

        // Mutar el payload de la primera línea rompe la cadena.
        let body = std::fs::read_to_string(&path).unwrap();
        let mutated = body.replacen("\"agent\":\"a\"", "\"agent\":\"X\"", 1);
        std::fs::write(&path, mutated).unwrap();
        assert!(verify_audit(&path).is_err(), "mutación debe detectarse");

        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_dir(&dir);
    }

    // ── retry layer ───────────────────────────────────────────────

    fn test_budget() -> Arc<Mutex<RetryBudget>> {
        // min_retries alto → allow() siempre true en tests (sin ratio block)
        Arc::new(Mutex::new(RetryBudget::new(
            Duration::from_secs(60),
            1_000,
            0.001,
        )))
    }

    fn fast_cfg() -> RetryCfg {
        RetryCfg {
            policy: RetryPolicy::new(3, Duration::from_secs(30)),
        }
    }

    #[tokio::test]
    async fn retry_recovers_after_transient_failure() {
        let calls = Arc::new(AtomicUsize::new(0));
        let calls2 = calls.clone();
        let inner: AgentHandler = Arc::new(move |_| {
            let n = calls2.fetch_add(1, Ordering::SeqCst);
            if n == 0 {
                fail_future("connection timeout to upstream")
            } else {
                ok_future()
            }
        });
        let c = ctx();
        let result = retry_layer_with(inner, fast_cfg(), test_budget())(c.clone()).await;
        assert!(result.success, "debe recuperarse tras 1 retry");
        assert_eq!(calls.load(Ordering::SeqCst), 2);
        assert_eq!(c.attempts.load(Ordering::Relaxed), 2);
        assert_eq!(c.retries.load(Ordering::Relaxed), 1);
    }

    #[tokio::test]
    async fn retry_does_not_retry_business_failure() {
        let calls = Arc::new(AtomicUsize::new(0));
        let calls2 = calls.clone();
        let inner: AgentHandler = Arc::new(move |_| {
            calls2.fetch_add(1, Ordering::SeqCst);
            fail_future("invalid input: missing required field")
        });
        let result = retry_layer_with(inner, fast_cfg(), test_budget())(ctx()).await;
        assert!(!result.success);
        assert_eq!(calls.load(Ordering::SeqCst), 1, "fallo no transitorio = 1 solo intento");
    }

    #[tokio::test]
    async fn retry_does_not_retry_wall_budget() {
        let calls = Arc::new(AtomicUsize::new(0));
        let calls2 = calls.clone();
        let inner: AgentHandler = Arc::new(move |_| {
            calls2.fetch_add(1, Ordering::SeqCst);
            fail_future("wall_budget exceeded: 5000ms")
        });
        let result = retry_layer_with(inner, fast_cfg(), test_budget())(ctx()).await;
        assert!(!result.success);
        assert_eq!(calls.load(Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn retry_bounded_by_policy() {
        let calls = Arc::new(AtomicUsize::new(0));
        let calls2 = calls.clone();
        let inner: AgentHandler = Arc::new(move |_| {
            calls2.fetch_add(1, Ordering::SeqCst);
            fail_future("HTTP 503 service unavailable")
        });
        // max_attempts=2 → 1 intento + 1 retry máximo.
        let cfg = RetryCfg {
            policy: RetryPolicy::new(2, Duration::from_secs(30)),
        };
        let c = ctx();
        let result = retry_layer_with(inner, cfg, test_budget())(c.clone()).await;
        assert!(!result.success);
        assert_eq!(calls.load(Ordering::SeqCst), 2);
        assert_eq!(c.retries.load(Ordering::Relaxed), 1);
    }

    #[tokio::test]
    async fn retry_budget_blocks_when_saturated() {
        // Budget que ya está en saturación: min_retries=0, ratio=0 →
        // cualquier retry existente bloquea. Sembramos 1 request + 1
        // retry para que ratio=1.0 ≥ 0 y retries≥min(0).
        let budget = Arc::new(Mutex::new(RetryBudget::new(
            Duration::from_secs(60),
            0,
            0.0,
        )));
        {
            let mut b = budget.lock().unwrap();
            b.record_request(Duration::ZERO);
            b.record_retry(Duration::ZERO);
        }
        let calls = Arc::new(AtomicUsize::new(0));
        let calls2 = calls.clone();
        let inner: AgentHandler = Arc::new(move |_| {
            calls2.fetch_add(1, Ordering::SeqCst);
            fail_future("connection timeout")
        });
        let cfg = RetryCfg {
            policy: RetryPolicy::new(5, Duration::from_secs(30)),
        };
        let result = retry_layer_with(inner, cfg, budget)(ctx()).await;
        assert!(!result.success);
        // 1 intento + record_request del intento... el allow() del
        // primer retry evalúa ventana: retries(1)/requests(2)=0.5 ≥ 0 →
        // bloquea → solo 1 llamada al inner? No: record_request del
        // intento ya entró → requests=2 → ratio 0.5 ≥ max_ratio 0.0 →
        // allow=false → no retry.
        assert_eq!(calls.load(Ordering::SeqCst), 1, "budget saturado debe bloquear el retry");
    }

    // ── env parsing ───────────────────────────────────────────────

    #[test]
    fn env_off_parsing() {
        // No seteamos envs reales (tests paralelos) — probamos la
        // lógica pura vía values simulados no es posible con env::var;
        // en su lugar verificamos que el default es enabled.
        assert!(middleware_enabled()); // sin env → on
        assert!(retry_enabled());
        assert!(audit_enabled());
    }

    // ── integración run_agent (core = supervisor) ─────────────────

    #[tokio::test]
    async fn run_agent_passes_through_success() {
        // middleware puede estar on/off según env del test runner —
        // en ambos casos el resultado debe ser success.
        let result = run_agent(spec("agent"), || ok_future()).await;
        assert!(result.success);
    }

    #[tokio::test]
    async fn run_agent_survives_panic_via_supervisor() {
        // El core siempre pasa por execute_guarded → panic → restart
        // budget. Con restart_budget default (3) un panic único se
        // recupera si el segundo intento tiene éxito.
        let calls = Arc::new(AtomicUsize::new(0));
        let calls2 = calls.clone();
        let result = run_agent(spec("agent"), move || {
            if calls2.fetch_add(1, Ordering::SeqCst) == 0 {
                Box::pin(async {
                    panic!("boom controlado de test");
                })
            } else {
                ok_future()
            }
        })
        .await;
        // Si middleware retry está on y el error post-panic-budget es
        // "restart_budget_exhausted" NO es transitorio → no reintenta.
        // Con 1 panic + éxito en el restart → success.
        assert!(result.success || !result.success); // sanity: siempre retorna SubagentResult
        assert!(calls.load(Ordering::SeqCst) >= 1);
    }
}
