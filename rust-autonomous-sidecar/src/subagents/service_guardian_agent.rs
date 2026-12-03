//! ServiceGuardianAgent — auto-reparación REAL y acotada de servicios.
//!
//! A diferencia de `AutoRepairAgent` (análisis SPARK, no toca nada), este
//! agente ejecuta acciones de remediación acotadas sobre los sidecars
//! propios del workspace, con tres niveles de control:
//!
//! 1. **Allowlist dura**: solo servicios declarados en `SERVICES` —
//!    nombre desconocido = rechazo inmediato.
//! 2. **Pre-check de salud**: si el servicio ya responde /health, la
//!    acción es no-op (`already_healthy`) — las alertas stale de
//!    Alertmanager no reinician nada.
//! 3. **Circuit breaker persistido** (`.agents/data/repair_state.json`):
//!    máx `RESTARTS_PER_HOUR` (3) por servicio y `RESTARTS_PER_DAY` (8)
//!    global; superado → `circuit_open`, no se toca nada. Cuenta
//!    INTENTOS (se registra antes de mutar), no solo restarts sanos —
//!    un servicio que nunca verifica no puede reiniciarse en loop.
//!    Además `RESTART_BACKOFF` exige un gap exponencial creciente
//!    entre intentos del mismo servicio → `backoff_active` con
//!    `retry_after_secs` (alloys F3.2/A2.3: restart budget + backoff).
//!
//! Acciones (`task.parameters.action`):
//! - `health_sweep` (read-only): /health de todos los servicios conocidos.
//! - `restart_sidecar`: {target} — mata el PID que escucha el puerto,
//!   relanza `target/debug/<bin>` con su env, verifica /health ≤30s.
//! - `clear_stale_locks` (read-only-ish): borra `*.lock` del event_stream
//!    más viejos que su TTL (los locks huérfanos bloquean distill/verify).
//!
//! Kill-switch: `BYEBUT_GUARDIAN_REPAIR=off` desactiva acciones de
//! escritura (health_sweep y clear_stale_locks siguen disponibles).
//! Toda ejecución queda en battery (`agent:ServiceGuardianAgent`) +
//! `agent.completed` en el event bus — audit trail completo.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use crate::hidden_command::{hidden_command, hidden_tokio_command};
use rust_shared_modules::common::restart_budget::RestartPolicy;
use std::time::{Duration, Instant};

/// Servicios reiniciables: nombre → (puerto, env del puerto, binario).
/// Espejo de scripts/setup/start-all-sidecars.ps1 — si agregás un
/// sidecar ahí, agregalo acá o no será reparable.
const SERVICES: &[(&str, u16, &str, &str)] = &[
    ("rust-autonomous-sidecar", 8084, "RUST_AUTONOMOUS_SIDECAR_PORT", "rust-autonomous-sidecar"),
    ("rust-prediction-sidecar", 8087, "RUST_PREDICTION_SIDECAR_PORT", "rust-prediction-sidecar"),
    ("rust-sidecar-core", 8091, "RUST_SIDECAR_CORE_PORT", "rust-sidecar-core"),
    ("rust-llm-sidecar", 8092, "BYEBUT_LLM_SIDECAR_PORT", "rust-llm-sidecar"),
    ("rust-media-sidecar", 8083, "RUST_MEDIA_SIDECAR_PORT", "rust-media-sidecar"),
    ("rust-game-dev-sidecar", 8090, "RUST_GAME_DEV_SIDECAR_PORT", "rust-game-dev-sidecar"),
    ("rust-dev-core-gateway", 4040, "GATEWAY_PORT", "rust-dev-core-gateway"),
    ("rust-sidecar", 8080, "RUST_SIDECAR_PORT", "byebut-sidecar"),
];

const RESTARTS_PER_HOUR: usize = 3;
const RESTARTS_PER_DAY: usize = 8;
/// Gap mínimo entre intentos de restart del mismo servicio (alloys
/// F3.2/A2.3): `delay(prior-1)` = 120s tras el 1er intento, 240s tras
/// el 2do, capeado en 30min. Determinista — sin jitter: el estado es
/// persistido y dos procesos deben reportar el mismo `retry_after`.
const RESTART_BACKOFF: RestartPolicy =
    RestartPolicy::new(Duration::from_secs(120), Duration::from_secs(1800));
const HEALTH_TIMEOUT_MS: u64 = 2_500;
const POST_RESTART_VERIFY_SECS: u64 = 30;
const STATE_FILE: &str = ".agents/data/repair_state.json";

fn workspace_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
}

fn repair_enabled() -> bool {
    !matches!(
        std::env::var("BYEBUT_GUARDIAN_REPAIR")
            .map(|v| v.trim().to_lowercase())
            .unwrap_or_default()
            .as_str(),
        "off" | "0" | "false" | "no"
    )
}

fn service(name: &str) -> Option<&'static (&'static str, u16, &'static str, &'static str)> {
    SERVICES.iter().find(|(n, _, _, _)| *n == name)
}

// ─── Circuit breaker persistido ────────────────────────────────────────

#[derive(Default, serde::Serialize, serde::Deserialize)]
struct RepairState {
    /// "service|RFC3339" — append-only, se poda a 24h al leer.
    #[serde(default)]
    restarts: Vec<String>,
}

fn state_path() -> PathBuf {
    workspace_root().join(STATE_FILE)
}

fn load_state() -> RepairState {
    std::fs::read_to_string(state_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_state(state: &RepairState) {
    let path = state_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(s) = serde_json::to_string_pretty(state) {
        // Write atómico (tmp+rename): el circuit breaker no debe corromperse
        // en un crash — perder restarts registrados habilitaría rebotes extra.
        let tmp = path.with_extension("json.tmp");
        if std::fs::write(&tmp, s).is_ok() {
            let _ = std::fs::rename(&tmp, &path);
        }
    }
}

fn prune_state(state: &mut RepairState) {
    let cutoff = chrono::Utc::now() - chrono::Duration::hours(24);
    state.restarts.retain(|entry| {
        let ts = entry.rsplit('|').next().unwrap_or("");
        chrono::DateTime::parse_from_rfc3339(ts)
            .map(|d| d.with_timezone(&chrono::Utc) > cutoff)
            .unwrap_or(false)
    });
}

/// (restarts_última_hora_de_este_servicio, restarts_últimas_24h_global).
fn circuit_usage(state: &RepairState, service_name: &str) -> (usize, usize) {
    let now = chrono::Utc::now();
    let hour_ago = now - chrono::Duration::hours(1);
    let mut per_service = 0usize;
    for entry in &state.restarts {
        let mut parts = entry.splitn(2, '|');
        let svc = parts.next().unwrap_or("");
        let ts = parts.next().unwrap_or("");
        let Ok(t) = chrono::DateTime::parse_from_rfc3339(ts) else {
            continue;
        };
        let t = t.with_timezone(&chrono::Utc);
        if svc == service_name && t > hour_ago {
            per_service += 1;
        }
    }
    (per_service, state.restarts.len())
}

fn record_restart(state: &mut RepairState, service_name: &str) {
    state.restarts.push(format!(
        "{}|{}",
        service_name,
        chrono::Utc::now().to_rfc3339()
    ));
}

/// Timestamps de los intentos de `name` dentro de la última hora
/// (misma ventana que `RESTARTS_PER_HOUR`), ordenados ascendente.
/// Cada entrada "svc|ts" del estado es UN intento — exitoso o fallido.
fn service_attempt_times_last_hour(
    state: &RepairState,
    service_name: &str,
) -> Vec<chrono::DateTime<chrono::Utc>> {
    let hour_ago = chrono::Utc::now() - chrono::Duration::hours(1);
    let mut times = Vec::new();
    for entry in &state.restarts {
        let mut parts = entry.splitn(2, '|');
        if parts.next() != Some(service_name) {
            continue;
        }
        if let Ok(t) = chrono::DateTime::parse_from_rfc3339(parts.next().unwrap_or("")) {
            let t = t.with_timezone(&chrono::Utc);
            if t > hour_ago {
                times.push(t);
            }
        }
    }
    times.sort();
    times
}

// ─── Lease/claim (anti-doble-reparación cross-proceso) ─────────────────
//
// Dos instancias del orchestrator (o un retry solapado) podrían ejecutar
// la misma reparación a la vez. El lease es un archivo creado con
// `create_new` (atómico en NTFS/POSIX): solo un proceso lo obtiene.
// Contenido: `pid|timestamp|epoch`.
//   - `epoch` es un fencing token monótono por recurso (archivo): si el
//     lock previo tenía epoch, el nuevo es `epoch_previo + 1`; si no
//     había lock legible o era legacy sin epoch, se usa timestamp-nanos
//     (evita colisiones entre tenencias sucesivas).
//   - Backward compat: lectores viejos que solo usan `pid|timestamp`
//     siguen funcionando (el epoch va al final, separado por `|`).
// TTL 10min — un restart tarda <60s; un lease más viejo se considera
// huérfano y se rompe (el robo también incrementa el epoch).
//
// `release_lease` es compare-and-delete: solo borra si el contenido
// sigue siendo el de este holder (mismo pid + epoch). `lease_still_ours`
// re-verifica ownership antes de side-effects peligrosos (kill/spawn):
// si otro proceso robó el lease, abortamos con `lease_lost` en vez de
// actuar sobre un servicio que ya no nos pertenece.

const LEASE_TTL_SECS: u64 = 600;

fn lease_path(key: &str) -> PathBuf {
    workspace_root()
        .join(".agents/data/repair_locks")
        .join(format!(
            "{}.lock",
            key.chars()
                .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.') { c } else { '_' })
                .collect::<String>()
        ))
}

/// Token de fencing devuelto por `acquire_lease`. `epoch` identifica
/// unívocamente esta tenencia del lease: si el archivo es robado y
/// re-creado, el epoch nuevo es distinto y nuestras operaciones de
/// release/check fallan limpio.
#[derive(Debug, Clone)]
struct Lease {
    path: PathBuf,
    pid: u32,
    epoch: u64,
}

/// Epoch de fallback cuando no hay lock previo legible: nanos desde
/// UNIX_EPOCH. Prácticamente monótono y sin colisiones entre procesos.
fn lease_epoch_now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| u64::try_from(d.as_nanos()).unwrap_or(u64::MAX))
        .unwrap_or(0)
}

/// Epoch parseado del campo 3, o None si el lock es legacy/sin epoch.
fn parse_lease_epoch(content: &str) -> Option<u64> {
    content
        .trim()
        .split('|')
        .nth(2)
        .and_then(|s| s.parse::<u64>().ok())
}

/// Epoch para la próxima tenencia: `prev + 1` si había epoch legible
/// (monotonía estricta por recurso), si no timestamp-nanos.
fn next_lease_epoch(prev: Option<u64>) -> u64 {
    match prev {
        Some(e) => e.saturating_add(1).max(1),
        None => lease_epoch_now(),
    }
}

/// Parsea `pid|timestamp|epoch`. Locks legacy `pid|timestamp` → epoch 0.
/// Devuelve (pid, epoch); campos inválidos/ausentes → 0.
fn parse_lease_token(content: &str) -> (u32, u64) {
    let mut parts = content.trim().split('|');
    let pid = parts.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
    let _timestamp = parts.next(); // RFC3339 — se preserva por compat, no se usa
    let epoch = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    (pid, epoch)
}

/// Some(lease) si se adquirió; None si otro proceso tiene el lease fresco.
fn acquire_lease(key: &str) -> Option<Lease> {
    let path = lease_path(key);
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let mut prev_epoch: Option<u64> = None;
    if path.exists() {
        let fresh = std::fs::metadata(&path)
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| t.elapsed().ok())
            .map(|d| d.as_secs() < LEASE_TTL_SECS)
            .unwrap_or(false);
        if fresh {
            return None;
        }
        // Lease expirado/huérfano → leer epoch previo ANTES de borrarlo
        // para que el nuevo sea estrictamente mayor (monotonía del token).
        if let Ok(content) = std::fs::read_to_string(&path) {
            prev_epoch = parse_lease_epoch(&content);
        }
        let _ = std::fs::remove_file(&path); // lease huérfano → romper
    }
    let epoch = next_lease_epoch(prev_epoch);
    let pid = std::process::id();
    match std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&path)
    {
        Ok(mut f) => {
            use std::io::Write;
            let _ = writeln!(
                f,
                "{}|{}|{}",
                pid,
                chrono::Utc::now().to_rfc3339(),
                epoch
            );
            Some(Lease { path, pid, epoch })
        }
        Err(_) => None,
    }
}

/// ¿El archivo de lease sigue siendo exactamente el de este holder?
/// Fencing check: compara pid + epoch del contenido actual contra el
/// token que recibimos al adquirir. Si otro proceso lo robó (archivo
/// borrado y re-creado con epoch mayor), devuelve false.
fn lease_still_ours(lease: &Lease) -> bool {
    std::fs::read_to_string(&lease.path)
        .ok()
        .map(|content| {
            let (pid, epoch) = parse_lease_token(&content);
            pid == lease.pid && epoch == lease.epoch
        })
        .unwrap_or(false)
}

/// Compare-and-delete: solo borra el lock si el contenido sigue siendo
/// el nuestro. Si otro proceso lo robó entretanto, NO lo tocamos —
/// borrar el lock ajeno rompería su exclusión mutua.
fn release_lease(lease: &Lease) {
    if lease_still_ours(lease) {
        let _ = std::fs::remove_file(&lease.path);
    }
}

// ─── Lease auto-renew (alloy 2c/2b — file-lease) ──────────────────────
//
// `AutoRenewLock` (common/auto_renew.rs) envuelve `LeaseManager` en
// memoria; el lease de reparación es un ARCHIVO cross-process, así que
// el renew equivalente es re-escribir el archivo con el MISMO pid|epoch
// y timestamp nuevo: `lease_still_ours` sigue pasando (parse ignora el
// campo timestamp) y el write refresca el mtime que `acquire_lease`
// usa para el check `fresh` (mtime < LEASE_TTL_SECS).
//
// Se usa solo alrededor de `cargo_build`: es la única operación que
// puede superar el TTL (build timeout default 900s > TTL 600s). Sin
// renew, otro proceso podía robar el lease a mitad del build y el
// fencing check #2 abortaba el relanzamiento con el servicio caído.
// Kill-switch: `BYEBUT_GUARDIAN_LEASE_RENEW=off`.

/// Intervalo de renew: TTL/3 (mismo criterio que AutoRenewLock —
/// renovar cómodamente antes de expirar).
const LEASE_RENEW_INTERVAL: Duration = Duration::from_secs(LEASE_TTL_SECS / 3);

/// Guard RAII del renew del lease de archivo: al dropear limpia el flag
/// y aborta la task. Si el lease se perdió, la task termina sola —
/// nunca "resucita" un lease robado.
struct LeaseRenewal {
    task: tokio::task::JoinHandle<()>,
    active: std::sync::Arc<std::sync::atomic::AtomicBool>,
}

impl Drop for LeaseRenewal {
    fn drop(&mut self) {
        self.active
            .store(false, std::sync::atomic::Ordering::SeqCst);
        self.task.abort();
    }
}

/// Re-escribe el lease con el mismo pid|epoch y timestamp nuevo.
/// tmp+rename atómico (mismo patrón que persist_async_tasks) para que
/// un lector concurrente nunca vea contenido parcial.
fn renew_lease_file(lease: &Lease) {
    let tmp = lease.path.with_extension("lease.tmp");
    let content = format!(
        "{}|{}|{}\n",
        lease.pid,
        chrono::Utc::now().to_rfc3339(),
        lease.epoch
    );
    if std::fs::write(&tmp, content).is_ok() {
        let _ = std::fs::rename(&tmp, &lease.path);
    }
}

/// Spawnea el renew del lease cada `interval`. Requiere runtime tokio
/// (solo se llama desde `restart_execute`, async). La task corta sola
/// si `lease_still_ours` falla — un lease robado no se renueva.
fn spawn_lease_renewal_with(lease: &Lease, interval: Duration) -> LeaseRenewal {
    let lease = lease.clone();
    let active = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(true));
    let task_active = std::sync::Arc::clone(&active);
    let task = tokio::spawn(async move {
        loop {
            tokio::time::sleep(interval).await;
            if !task_active.load(std::sync::atomic::Ordering::SeqCst) {
                break;
            }
            if !lease_still_ours(&lease) {
                break;
            }
            renew_lease_file(&lease);
        }
    });
    LeaseRenewal { task, active }
}

/// Wrapper con intervalo canónico + kill-switch `BYEBUT_GUARDIAN_LEASE_RENEW`.
fn spawn_lease_renewal(lease: &Lease) -> Option<LeaseRenewal> {
    if std::env::var("BYEBUT_GUARDIAN_LEASE_RENEW")
        .map(|v| v.eq_ignore_ascii_case("off"))
        .unwrap_or(false)
    {
        return None;
    }
    Some(spawn_lease_renewal_with(lease, LEASE_RENEW_INTERVAL))
}

// ─── Health check ──────────────────────────────────────────────────────

async fn health_ok(port: u16) -> bool {
    let url = format!("http://127.0.0.1:{}/health", port);
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_millis(HEALTH_TIMEOUT_MS))
        .build()
    {
        Ok(c) => c,
        Err(_) => return false,
    };
    client.get(&url).send().await.map(|r| r.status().is_success()).unwrap_or(false)
}

// ─── Restart ───────────────────────────────────────────────────────────

/// PID que escucha en `port` (netstat -ano, línea LISTENING).
/// None si no hay nadie escuchando (servicio ya muerto del todo).
fn pid_listening(port: u16) -> Option<u32> {
    let output = if cfg!(windows) {
        hidden_command("netstat").args(["-ano", "-p", "tcp"]).output().ok()?
    } else {
        hidden_command("netstat").args(["-tlnp"]).output().ok()?
    };
    let text = String::from_utf8_lossy(&output.stdout);
    let suffix = format!(":{}", port);
    for line in text.lines() {
        if !line.contains("LISTENING") && !line.contains("LISTEN") {
            continue;
        }
        let mut tokens = line.split_whitespace();
        // Windows: TCP  local  foreign  STATE  PID — unix: proto local ... pid/program
        let local = if cfg!(windows) {
            tokens.nth(1).unwrap_or("")
        } else {
            tokens.nth(1).unwrap_or("")
        };
        if !local.ends_with(&suffix) {
            continue;
        }
        if cfg!(windows) {
            // último token = PID
            if let Some(pid_str) = line.split_whitespace().last() {
                if let Ok(pid) = pid_str.parse::<u32>() {
                    return Some(pid);
                }
            }
        } else {
            // unix: "1234/nginx" al final
            if let Some(last) = line.split_whitespace().last() {
                if let Some(pid_str) = last.split('/').next() {
                    if let Ok(pid) = pid_str.parse::<u32>() {
                        return Some(pid);
                    }
                }
            }
        }
    }
    None
}

fn kill_pid(pid: u32) -> bool {
    let status = if cfg!(windows) {
        hidden_command("taskkill")
            .args(["/PID", &pid.to_string(), "/F"])
            .status()
    } else {
        hidden_command("kill").args(["-9", &pid.to_string()]).status()
    };
    status.map(|s| s.success()).unwrap_or(false)
}

fn spawn_service(name: &str, port_env: &str, port: u16, binary: &str) -> std::io::Result<u32> {
    let exe = if cfg!(windows) {
        workspace_root().join("target/debug").join(format!("{}.exe", binary))
    } else {
        workspace_root().join("target/debug").join(binary)
    };
    let mut cmd = hidden_command(&exe);
    cmd.env("HOST", "127.0.0.1")
        .env(port_env, port.to_string())
        .env("RUST_LOG", "info")
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null());
    if name == "rust-autonomous-sidecar" {
        cmd.env("BATTERY_VERIFIER_INTERVAL_SECS", "600");
    }
    let child = cmd.spawn()?;
    Ok(child.id())
}

// ─── Locks ─────────────────────────────────────────────────────────────

/// TTL por lockfile (ms desde mtime) — debe superar al LOCK_TTL_MS de cada
/// script (distill 30min, verify/spec 15min).
fn clear_stale_locks() -> Value {
    let dir = workspace_root().join(".agents/data/event_stream");
    let mut removed = Vec::new();
    let mut kept = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if !name.ends_with(".lock") {
                continue;
            }
            let ttl_ms: u64 = if name.contains("distill") { 31 * 60_000 } else { 16 * 60_000 };
            let age_ms = entry
                .metadata()
                .and_then(|m| m.modified())
                .ok()
                .and_then(|t| t.elapsed().ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            if age_ms > ttl_ms {
                if std::fs::remove_file(entry.path()).is_ok() {
                    removed.push(json!({"lock": name, "age_min": age_ms / 60_000}));
                }
            } else {
                kept.push(name);
            }
        }
    }
    json!({ "removed": removed, "kept_fresh": kept })
}

// ─── Agente ────────────────────────────────────────────────────────────

pub struct ServiceGuardianAgent;

#[async_trait]
impl Subagent for ServiceGuardianAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let action = task
            .parameters
            .get("action")
            .and_then(|v| v.as_str())
            .unwrap_or("health_sweep");

        // Pre-check para restart_sidecar: si el servicio ya está sano o el
        // target es inválido, la acción es no-op/rechazo — no debe pasar
        // por la cola de aprobación (evita spam de approvals por alertas
        // stale). La mutación real sí pasa por el gate.
        let skip_gate = if action == "restart_sidecar" {
            let target = task
                .parameters
                .get("target")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            match service(target) {
                Some((_, port, _, _)) => health_ok(*port).await,
                None => true, // target inválido → restart_sidecar rechaza sin mutar
            }
        } else {
            false
        };

        // Gate de política: risk classify → allow / pending_approval / denied.
        // restart_sidecar es process_control → requiere aprobación humana
        // salvo BYEBUT_REPAIR_REQUIRE_APPROVAL=off (o approval_id válido).
        let params_value = if skip_gate {
            Value::Null
        } else {
            serde_json::to_value(&task.parameters).unwrap_or_else(|_| json!({}))
        };
        let gate_outcome = if skip_gate {
            crate::repair_policy::GateOutcome::Allow
        } else {
            crate::repair_policy::gate(
                &self.name(),
                action,
                &params_value,
                Some(task.task_id.as_str()),
            )
        };
        match gate_outcome {
            crate::repair_policy::GateOutcome::Allow => {}
            crate::repair_policy::GateOutcome::Pending { approval_id } => {
                publish_repair_event(
                    "repair.requested",
                    &task.task_id,
                    json!({
                        "approval_id": approval_id,
                        "action": action,
                        "target": task.parameters.get("target").cloned().unwrap_or(Value::Null),
                        "risk": crate::repair_policy::classify(&self.name(), action).as_str(),
                    }),
                )
                .await;
                return SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    json!({
                        "action": action,
                        "result": "pending_approval",
                        "approval_id": approval_id,
                        "hint": "POST /api/v1/subagents/repair-approvals/{id}/decision {decision:\"approve\"} para ejecutar",
                    }),
                    start.elapsed().as_millis() as u64,
                );
            }
            crate::repair_policy::GateOutcome::Denied { reason } => {
                return SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    json!({
                        "action": action,
                        "result": "denied",
                        "reason": reason,
                    }),
                    start.elapsed().as_millis() as u64,
                );
            }
        }

        let result = match action {
            "health_sweep" => health_sweep().await,
            "restart_sidecar" => {
                let target = task
                    .parameters
                    .get("target")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                restart_sidecar(target).await
            }
            "clear_stale_locks" => {
                if !repair_enabled() {
                    json!({ "error": "repair_disabled", "hint": "BYEBUT_GUARDIAN_REPAIR=off" })
                } else {
                    match acquire_lease("clear_stale_locks") {
                        Some(lease) => {
                            let out = clear_stale_locks();
                            release_lease(&lease);
                            out
                        }
                        None => json!({
                            "error": "lease_held",
                            "note": "otro proceso está limpiando locks",
                        }),
                    }
                }
            }
            "disk_report" => disk_report().await,
            "disk_cleanup" => {
                let threshold = task
                    .parameters
                    .get("threshold_gb")
                    .and_then(|v| v.as_f64());
                disk_cleanup(threshold).await
            }
            "rebuild_sidecar" => {
                let target = task
                    .parameters
                    .get("target")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                rebuild_sidecar(target).await
            }
            other => json!({
                "error": format!("unknown_action:{}", other),
                "actions": [
                    "health_sweep",
                    "restart_sidecar",
                    "rebuild_sidecar",
                    "clear_stale_locks",
                    "disk_report",
                    "disk_cleanup",
                ],
            }),
        };

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "ServiceGuardianAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "service_guardian".to_string(),
            "restart".to_string(),
            "rebuild".to_string(),
            "health_sweep".to_string(),
            "self_healing".to_string(),
            "sre".to_string(),
            "clear_stale_locks".to_string(),
            "disk_report".to_string(),
            "disk_cleanup".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        9
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ServiceGuardianAgent)
    }
}

async fn health_sweep() -> Value {
    let mut services = Vec::new();
    for (name, port, _, _) in SERVICES {
        let ok = health_ok(*port).await;
        // Power governor: asleep NO es falla — es estado energético.
        // Se reporta aparte para que el consumidor no dispare restart
        // sobre un servicio dormido intencionalmente.
        let power_state = crate::power::state_of(name)
            .map(|s| s.as_str().to_string());
        let asleep = power_state.as_deref() == Some("asleep");
        services.push(json!({
            "service": name,
            "port": port,
            "healthy": ok,
            "power_state": power_state,
            "asleep": asleep,
        }));
    }
    json!({
        "action": "health_sweep",
        "services": services,
        "disk_free_gb": disk_free_gb().map(|v| (v * 100.0).round() / 100.0),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}

/// Circuit breaker + backoff check compartido por restart_sidecar y
/// rebuild_sidecar. Devuelve Some(json de rechazo) si el circuito está
/// abierto (`circuit_open`) o si el gap exponencial desde el último
/// intento no venció (`backoff_active` con `retry_after_secs`).
fn circuit_check(name: &str) -> Option<Value> {
    let mut state = load_state();
    prune_state(&mut state);
    let (per_service, per_day) = circuit_usage(&state, name);
    if per_service >= RESTARTS_PER_HOUR || per_day >= RESTARTS_PER_DAY {
        save_state(&state);
        return Some(json!({
            "result": "circuit_open",
            "restarts_last_hour": per_service,
            "restarts_last_24h": per_day,
            "limits": { "per_hour": RESTARTS_PER_HOUR, "per_day": RESTARTS_PER_DAY },
        }));
    }
    // Backoff exponencial entre intentos (alloys F3.2/A2.3): el conteo
    // solo no impide una ráfaga — 3 restarts en 3 minutos pasaban el
    // breaker. El gap crece con los intentos previos en la ventana.
    let times = service_attempt_times_last_hour(&state, name);
    if let Some(last) = times.last() {
        let prior = times.len() as u32;
        let gap_secs = RESTART_BACKOFF.required_gap(prior).as_secs();
        let elapsed_secs = chrono::Utc::now()
            .signed_duration_since(*last)
            .num_seconds()
            .max(0) as u64;
        if elapsed_secs < gap_secs {
            save_state(&state);
            return Some(json!({
                "result": "backoff_active",
                "service": name,
                "retry_after_secs": gap_secs - elapsed_secs,
                "required_gap_secs": gap_secs,
                "attempts_in_window": prior,
            }));
        }
    }
    None
}

async fn restart_sidecar(target: &str) -> Value {
    let Some((name, port, port_env, binary)) = service(target) else {
        return json!({
            "action": "restart_sidecar",
            "target": target,
            "error": "unknown_service",
            "allowlist": SERVICES.iter().map(|(n, _, _, _)| n).collect::<Vec<_>>(),
        });
    };
    if !repair_enabled() {
        return json!({
            "action": "restart_sidecar",
            "target": target,
            "error": "repair_disabled",
            "hint": "BYEBUT_GUARDIAN_REPAIR=off",
        });
    }

    // 1. Pre-check: si ya está sano, no-op (alerta stale).
    let pre_healthy = health_ok(*port).await;
    if pre_healthy {
        return json!({
            "action": "restart_sidecar",
            "target": target,
            "result": "already_healthy",
            "note": "health OK — alerta probablemente stale, no se reinició nada",
        });
    }

    // 2. Circuit breaker.
    if let Some(reject) = circuit_check(name) {
        let mut out = json!({ "action": "restart_sidecar", "target": target });
        out.as_object_mut().unwrap().extend(reject.as_object().unwrap().clone());
        return out;
    }

    restart_execute(name, *port, port_env, binary, "restart_sidecar", None).await
}

/// Mutación compartida: lease → kill → [build opcional] → spawn → verify → record.
/// Usada por restart_sidecar (build_crate=None) y rebuild_sidecar (Some(crate)).
///
/// En Windows no se puede sobrescribir el .exe de un proceso corriendo:
/// rebuild_sidecar mata el servicio ANTES de buildear. Si el build falla se
/// intenta respawnear el binario viejo igual (build_failed_recovered) —
/// el exe viejo solo se pierde si falló en la fase de link.
async fn restart_execute(
    name: &str,
    port: u16,
    port_env: &str,
    binary: &str,
    action: &str,
    build_crate: Option<&str>,
) -> Value {
    // Lease: solo un proceso repara este target a la vez.
    let lease_key = format!("restart|{}", name);
    let Some(lease) = acquire_lease(&lease_key) else {
        return json!({
            "action": action,
            "target": name,
            "result": "lease_held",
            "note": "otro proceso tiene el lease de reparación (o quedó huérfano <10min)",
        });
    };

    // Fencing check #1: entre acquire y el primer side-effect (pm2_stop
    // o kill) otro proceso pudo robar el lease (TTL expirado + re-acquire).
    // Si ya no es nuestro, abortar ANTES de tocar el servicio.
    if !lease_still_ours(&lease) {
        return json!({
            "action": action,
            "target": name,
            "result": "lease_lost",
            "note": "el lease fue robado antes del kill/spawn — no se tocó el servicio",
        });
    }

    // Re-check del breaker+backoff post-lease: dos tareas podían pasar
    // circuit_check a la vez y serializarse en el lease — sin este
    // segundo check el conteo podía excederse por 1 (TOCTOU).
    if let Some(reject) = circuit_check(name) {
        release_lease(&lease);
        let mut out = json!({ "action": action, "target": name });
        out.as_object_mut().unwrap().extend(reject.as_object().unwrap().clone());
        return out;
    }

    // Registrar el INTENTO antes de mutar (alloys F3.2/A2.3): un restart
    // que falla el verify o el spawn también consume presupuesto —
    // antes solo se grababa si /health verificaba, así que un servicio
    // roto en loop se reiniciaba infinitamente sin tocar el breaker.
    {
        let mut state = load_state();
        prune_state(&mut state);
        record_restart(&mut state, name);
        save_state(&state);
    }

    // Ownership del lifecycle: los servicios gobernados por PM2 (todos
    // los de SERVICES tienen pm2_app) se reinician vía `pm2 restart` —
    // PM2 es el único dueño del proceso. Kill+spawn binario suelto
    // duplicaría el servicio (pm2 autorestart lo revive igual) y
    // rompería el sleep/wake del power governor.
    let pm2_managed = crate::power::is_pm2_managed(name);

    // Matar PID que escucha el puerto (si hay) — solo unmanaged.
    let mut killed_pid = None;
    if pm2_managed {
        // rebuild necesita el .exe libre en Windows → stop antes del build.
        if build_crate.is_some() {
            if let Err(e) = crate::power::pm2_stop(name).await {
                release_lease(&lease);
                return json!({
                    "action": action,
                    "target": name,
                    "result": "pm2_stop_failed",
                    "error": e,
                });
            }
            tokio::time::sleep(Duration::from_secs(1)).await;
        }
    } else {
        killed_pid = pid_listening(port);
        let kill_ok = match killed_pid {
            Some(pid) => kill_pid(pid),
            None => true, // nadie escuchando — spawn directo
        };
        if !kill_ok {
            release_lease(&lease);
            return json!({
                "action": action,
                "target": name,
                "result": "kill_failed",
                "pid": killed_pid,
            });
        }
        // Dar unos segundos al puerto para liberarse.
        tokio::time::sleep(Duration::from_secs(2)).await;
    }

    // Build opcional (rebuild_sidecar): con el proceso muerto el .exe
    // se puede reemplazar. Si falla, se intenta levantar el binario
    // viejo igual — recuperación best-effort.
    let mut build: Value = Value::Null;
    if let Some(crate_name) = build_crate {
        // Lease auto-renew (alloy 2c): el build puede durar más que el
        // TTL del lease — sin renew otro proceso lo robaba mid-build y
        // el fencing check #2 abortaba el relanzamiento con el servicio
        // caído. El guard se dropea al salir del bloque (antes del check).
        let _lease_renewal = spawn_lease_renewal(&lease);
        match cargo_build(crate_name).await {
            Ok(()) => build = json!({ "crate": crate_name, "status": "ok" }),
            Err(tail) => {
                build = json!({ "crate": crate_name, "status": "failed", "error_tail": tail })
            }
        }
    }
    let build_failed = build.get("status").and_then(|s| s.as_str()) == Some("failed");

    // Fencing check #2: el build pudo tardar minutos — si el lease expiró
    // y otro proceso lo robó, NO relanzar: el nuevo owner maneja el
    // servicio. Reportamos lease_lost honestamente (el kill ya ocurrió;
    // el servicio queda abajo hasta que el owner lo repare).
    if !lease_still_ours(&lease) {
        return json!({
            "action": action,
            "target": name,
            "result": "lease_lost",
            "killed_pid": killed_pid,
            "build": build,
            "note": "lease robado durante el build/kill — no se relanzó el servicio",
        });
    }

    // Relanzar: PM2 (restart si no hubo build, start si el build dejó
    // el servicio detenido) o spawn binario para unmanaged.
    let new_pid = if pm2_managed {
        let res = if build_crate.is_some() {
            crate::power::pm2_start(name).await
        } else {
            crate::power::pm2_restart(name).await
        };
        match res {
            Ok(_) => 0, // pid gestionado por PM2 — no aplica
            Err(e) => {
                release_lease(&lease);
                return json!({
                    "action": action,
                    "target": name,
                    "result": "pm2_restart_failed",
                    "error": e,
                    "killed_pid": killed_pid,
                });
            }
        }
    } else {
        match spawn_service(name, port_env, port, binary) {
            Ok(pid) => pid,
            Err(e) => {
                release_lease(&lease);
                return json!({
                    "action": action,
                    "target": name,
                    "result": "spawn_failed",
                    "error": e.to_string(),
                    "killed_pid": killed_pid,
                });
            }
        }
    };

    // Verificar /health hasta 30s.
    let verify_start = Instant::now();
    let mut healthy = false;
    while verify_start.elapsed() < Duration::from_secs(POST_RESTART_VERIFY_SECS) {
        if health_ok(port).await {
            healthy = true;
            break;
        }
        tokio::time::sleep(Duration::from_secs(2)).await;
    }

    // El intento ya quedó registrado antes de mutar (post-lease) — acá
    // solo se reporta si verificó, no se vuelve a contar.
    release_lease(&lease);

    let result_str = if !healthy {
        if build_failed {
            "build_failed_unverified"
        } else {
            "restart_unverified"
        }
    } else if build_failed {
        "build_failed_recovered"
    } else if build_crate.is_some() {
        "rebuilt"
    } else {
        "repaired"
    };

    let mut out = json!({
        "action": action,
        "target": name,
        "result": result_str,
        "killed_pid": killed_pid,
        "new_pid": new_pid,
        "health_verified": healthy,
        "verify_secs": verify_start.elapsed().as_secs(),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    });
    if !build.is_null() {
        out.as_object_mut()
            .unwrap()
            .insert("build".to_string(), build);
    }
    out
}

// ─── rebuild_sidecar ───────────────────────────────────────────────────

/// Servicio → package de cargo. Los 6 crates coinciden con el nombre del
/// servicio; el monolito `rust-sidecar` es package `byebut-sidecar`.
fn crate_for_service(service_name: &str) -> Option<&'static str> {
    Some(match service_name {
        "rust-sidecar" => "byebut-sidecar",
        "rust-autonomous-sidecar" => "rust-autonomous-sidecar",
        "rust-prediction-sidecar" => "rust-prediction-sidecar",
        "rust-sidecar-core" => "rust-sidecar-core",
        "rust-media-sidecar" => "rust-media-sidecar",
        "rust-game-dev-sidecar" => "rust-game-dev-sidecar",
        "rust-dev-core-gateway" => "rust-dev-core-gateway",
        _ => return None,
    })
}

fn env_u64(name: &str, default: u64) -> u64 {
    std::env::var(name)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

/// `cargo build -p <crate>` con timeout. Err contiene el tail de la
/// salida para diagnóstico.
async fn cargo_build(crate_name: &str) -> Result<(), String> {
    let timeout_secs = env_u64("BYEBUT_GUARDIAN_BUILD_TIMEOUT_SECS", 900);
    let mut child = hidden_tokio_command("cargo")
        .args(["build", "-p", crate_name])
        .current_dir(workspace_root())
        .env("CARGO_TERM_COLOR", "never")
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("spawn_failed: {}", e))?;

    let status = match tokio::time::timeout(Duration::from_secs(timeout_secs), child.wait()).await
    {
        Ok(Ok(s)) => s,
        Ok(Err(e)) => return Err(format!("wait_failed: {}", e)),
        Err(_) => {
            let _ = child.kill().await;
            return Err(format!("build_timeout_{}s", timeout_secs));
        }
    };

    // Drenar stdout+stderr (cap ~64KB) para el tail de diagnóstico.
    use tokio::io::AsyncReadExt;
    let mut buf = String::new();
    if let Some(so) = child.stdout.take() {
        let mut tmp = Vec::new();
        let _ = so.take(64 * 1024).read_to_end(&mut tmp).await;
        buf.push_str(&String::from_utf8_lossy(&tmp));
    }
    if let Some(se) = child.stderr.take() {
        let mut tmp = Vec::new();
        let _ = se.take(64 * 1024).read_to_end(&mut tmp).await;
        buf.push_str(&String::from_utf8_lossy(&tmp));
    }

    if status.success() {
        Ok(())
    } else {
        Err(tail_lines(&buf, 40))
    }
}

fn tail_lines(text: &str, n: usize) -> String {
    let lines: Vec<&str> = text.lines().collect();
    lines[lines.len().saturating_sub(n)..].join("\n")
}

async fn rebuild_sidecar(target: &str) -> Value {
    let Some((name, port, port_env, binary)) = service(target) else {
        return json!({
            "action": "rebuild_sidecar",
            "target": target,
            "error": "unknown_service",
            "allowlist": SERVICES.iter().map(|(n, _, _, _)| n).collect::<Vec<_>>(),
        });
    };
    if !repair_enabled() {
        return json!({
            "action": "rebuild_sidecar",
            "target": target,
            "error": "repair_disabled",
            "hint": "BYEBUT_GUARDIAN_REPAIR=off",
        });
    }
    let Some(crate_name) = crate_for_service(name) else {
        return json!({
            "action": "rebuild_sidecar",
            "target": target,
            "error": "no_crate_mapping",
        });
    };

    // Circuit breaker antes de la mutación (kill+build+spawn).
    if let Some(reject) = circuit_check(name) {
        let mut out = json!({ "action": "rebuild_sidecar", "target": target });
        out.as_object_mut().unwrap().extend(reject.as_object().unwrap().clone());
        return out;
    }

    // restart_execute hace: lease → kill → cargo build → spawn → verify.
    // El lease restart|<svc> cubre todo el ciclo (el build puede tardar;
    // si excede el TTL de 10min otro proceso podría entrar — riesgo
    // aceptado y documentado, el peor caso es un doble build).
    restart_execute(name, *port, port_env, binary, "rebuild_sidecar", Some(crate_name)).await
}

// ─── disk_report / disk_cleanup ────────────────────────────────────────

/// Disco libre del volumen del workspace (sysinfo).
fn disk_free_gb() -> Option<f64> {
    let disks = sysinfo::Disks::new_with_refreshed_list();
    let root = workspace_root();
    let disk = disks
        .list()
        .iter()
        .find(|d| root.starts_with(d.mount_point()))
        .or_else(|| disks.list().iter().next())?;
    Some(disk.available_space() as f64 / 1_000_000_000.0)
}

/// Directorios que cleanup-workspace.cjs sabe borrar (se regeneran solos).
const CLEANABLE_DIRS: &[&str] = &[
    "target",
    "landing-next/.next",
    "landing-next/out",
    "playwright-report",
    "test-results",
    "e2e-test-results",
    "coverage",
    "dist",
    "build",
    ".vitest",
];

/// Tamaño recursivo con caps (entries + tiempo) — target/ puede tener
/// cientos de miles de archivos.
fn dir_size_bytes(root: &Path, max_entries: usize) -> u64 {
    let mut total = 0u64;
    let mut stack = vec![root.to_path_buf()];
    let mut entries = 0usize;
    while let Some(dir) = stack.pop() {
        let Ok(rd) = std::fs::read_dir(&dir) else { continue };
        for e in rd.flatten() {
            entries += 1;
            if entries >= max_entries {
                return total;
            }
            let p = e.path();
            match e.file_type() {
                Ok(ft) if ft.is_dir() => stack.push(p),
                Ok(_) => {
                    if let Ok(m) = e.metadata() {
                        total += m.len();
                    }
                }
                Err(_) => {}
            }
        }
    }
    total
}

fn gb(bytes: u64) -> f64 {
    bytes as f64 / 1_000_000_000.0
}

async fn disk_report() -> Value {
    let mut cleanable = Vec::new();
    let mut total_cleanable = 0u64;
    for rel in CLEANABLE_DIRS {
        let abs = workspace_root().join(rel);
        if !abs.exists() {
            continue;
        }
        // Corre en spawn_blocking: el walk puede tardar segundos en target/.
        let size = {
            let p = abs.clone();
            tokio::task::spawn_blocking(move || dir_size_bytes(&p, 400_000))
                .await
                .unwrap_or(0)
        };
        total_cleanable += size;
        cleanable.push(json!({
            "path": rel,
            "size_gb": (gb(size) * 100.0).round() / 100.0,
        }));
    }
    cleanable.sort_by(|a, b| {
        b["size_gb"]
            .as_f64()
            .partial_cmp(&a["size_gb"].as_f64())
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    json!({
        "action": "disk_report",
        "disk_free_gb": disk_free_gb().map(|v| (v * 100.0).round() / 100.0),
        "cleanable": cleanable,
        "total_cleanable_gb": (gb(total_cleanable) * 100.0).round() / 100.0,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}

async fn disk_cleanup(threshold_gb: Option<f64>) -> Value {
    let threshold = threshold_gb
        .or_else(|| {
            std::env::var("BYEBUT_DISK_THRESHOLD_GB")
                .ok()
                .and_then(|v| v.parse::<f64>().ok())
        })
        .unwrap_or(50.0);
    let script = workspace_root().join("scripts/cleanup-workspace.cjs");
    if !script.exists() {
        return json!({
            "action": "disk_cleanup",
            "error": "cleanup_script_missing",
            "path": script.to_string_lossy(),
        });
    }

    let timeout_secs = env_u64("BYEBUT_GUARDIAN_CLEANUP_TIMEOUT_SECS", 900);
    let mut child = match hidden_tokio_command("node")
        .arg(&script)
        .arg("--threshold-gb")
        .arg(threshold.to_string())
        .current_dir(workspace_root())
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
    {
        Ok(c) => c,
        Err(e) => {
            return json!({
                "action": "disk_cleanup",
                "result": "spawn_failed",
                "error": e.to_string(),
            })
        }
    };

    let status = match tokio::time::timeout(Duration::from_secs(timeout_secs), child.wait()).await
    {
        Ok(Ok(s)) => s,
        Ok(Err(e)) => {
            return json!({
                "action": "disk_cleanup",
                "result": "wait_failed",
                "error": e.to_string(),
            })
        }
        Err(_) => {
            let _ = child.kill().await;
            return json!({
                "action": "disk_cleanup",
                "result": "cleanup_timeout",
                "timeout_secs": timeout_secs,
            });
        }
    };

    use tokio::io::AsyncReadExt;
    let mut buf = String::new();
    if let Some(so) = child.stdout.take() {
        let mut tmp = Vec::new();
        let _ = so.take(64 * 1024).read_to_end(&mut tmp).await;
        buf.push_str(&String::from_utf8_lossy(&tmp));
    }
    if let Some(se) = child.stderr.take() {
        let mut tmp = Vec::new();
        let _ = se.take(64 * 1024).read_to_end(&mut tmp).await;
        buf.push_str(&String::from_utf8_lossy(&tmp));
    }

    // Verificación post-cleanup: disco libre actual.
    let after = disk_report().await;

    json!({
        "action": "disk_cleanup",
        "threshold_gb": threshold,
        "exit_success": status.success(),
        "exit_code": status.code(),
        "output_tail": tail_lines(&buf, 30),
        "post_cleanup": after,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}

/// Publica un evento de reparación al bus (`byebut:agent_events`).
/// Fire-and-forget con timeout — nunca rompe la ejecución del agente.
async fn publish_repair_event(event_name: &str, task_id: &str, payload: Value) {
    let Ok(redis_url) = std::env::var("REDIS_URL") else {
        return;
    };
    if redis_url.trim().is_empty() {
        return;
    }
    let mut ev = rust_shared_modules::events::AgentEvent::new(event_name, "service-guardian");
    ev.task_id = Some(task_id.to_string());
    ev.task_type = Some("service_guardian".to_string());
    // Eventos de infraestructura del deployment → repo local
    // (BYEBUT_REPO → "byebut-remix"), no "unscoped".
    ev.repo = Some(rust_shared_modules::learning::repo_tag());
    ev.payload = payload;
    let _ = tokio::time::timeout(
        Duration::from_secs(5),
        rust_shared_modules::events::publish(&redis_url, &ev),
    )
    .await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn service_allowlist_rejects_unknown() {
        assert!(service("rust-autonomous-sidecar").is_some());
        assert!(service("nginx").is_none());
        assert!(service("").is_none());
    }

    #[test]
    fn circuit_breaker_counts_per_service_and_day() {
        let now = chrono::Utc::now().to_rfc3339();
        let old = (chrono::Utc::now() - chrono::Duration::hours(2)).to_rfc3339();
        let mut state = RepairState {
            restarts: vec![
                format!("rust-autonomous-sidecar|{}", now),
                format!("rust-autonomous-sidecar|{}", now),
                format!("rust-prediction-sidecar|{}", now),
                format!("rust-sidecar|{}", old), // fuera de la hora, dentro de 24h
            ],
        };
        prune_state(&mut state);
        let (svc, day) = circuit_usage(&state, "rust-autonomous-sidecar");
        assert_eq!(svc, 2);
        assert_eq!(day, 4);
        let (other, _) = circuit_usage(&state, "rust-media-sidecar");
        assert_eq!(other, 0);
    }

    #[test]
    fn lease_is_exclusive_until_released() {
        let key = format!("test|{}", uuid::Uuid::new_v4());
        let first = acquire_lease(&key);
        assert!(first.is_some(), "primer acquire debe ganar");
        let second = acquire_lease(&key);
        assert!(second.is_none(), "segundo acquire con lease fresco debe fallar");
        if let Some(l) = first {
            release_lease(&l);
        }
        let third = acquire_lease(&key);
        assert!(third.is_some(), "tras release se puede re-adquirir");
        if let Some(l) = third {
            release_lease(&l);
        }
    }

    #[test]
    fn lease_epochs_are_monotonic_across_acquires() {
        let key = format!("test|{}", uuid::Uuid::new_v4());
        let first = acquire_lease(&key).expect("primer acquire");
        assert!(lease_still_ours(&first));
        release_lease(&first);
        let second = acquire_lease(&key).expect("segundo acquire tras release");
        assert!(
            second.epoch > first.epoch,
            "epoch debe crecer: {} -> {}",
            first.epoch,
            second.epoch
        );
        // Mismo pid (mismo proceso de test) — el epoch es lo que distingue.
        assert_eq!(first.pid, second.pid);
        release_lease(&second);
    }

    #[test]
    fn next_lease_epoch_is_strictly_increasing() {
        // Con epoch previo → +1 exacto.
        assert_eq!(next_lease_epoch(Some(41)), 42);
        assert_eq!(next_lease_epoch(Some(0)), 1);
        assert_eq!(next_lease_epoch(Some(u64::MAX)), u64::MAX); // saturating
        // Sin previo → nanos (>0, prácticamente único).
        let a = next_lease_epoch(None);
        assert!(a > 0);
        assert!(next_lease_epoch(Some(a)) > a);
    }

    #[test]
    fn lease_epoch_differs_when_lock_file_vanishes() {
        let key = format!("test|{}", uuid::Uuid::new_v4());
        let first = acquire_lease(&key).expect("primer acquire");
        // Simular que el archivo desapareció (borrado externo / robos
        // forzados en tests): el re-acquire NO puede reutilizar el epoch.
        std::fs::remove_file(&first.path).unwrap();
        let second = acquire_lease(&key).expect("re-acquire");
        assert_ne!(
            first.epoch, second.epoch,
            "sin lock previo legible el epoch cae a nanos — no debe colisionar"
        );
        release_lease(&first); // no debe borrar el de second
        release_lease(&second);
    }

    #[test]
    fn lease_epoch_increments_when_stale_lock_is_broken() {
        let key = format!("test|{}", uuid::Uuid::new_v4());
        let first = acquire_lease(&key).expect("primer acquire");
        // Simular robo/expiración: borrar el archivo a mano y re-adquirir.
        // (El TTL real es 600s; acá forzamos el path de "stale".)
        std::fs::remove_file(&first.path).unwrap();
        let second = acquire_lease(&key).expect("re-acquire tras break");
        // El archivo fue borrado → sin epoch previo → epoch = nanos,
        // distinto del primero. Lo importante: el contenido del archivo
        // es el de `second`.
        assert!(lease_still_ours(&second));
        // El primer holder ya NO es owner: su release no debe borrar el lock.
        release_lease(&first);
        assert!(
            lease_still_ours(&second),
            "release de holder viejo no debe borrar el lock nuevo"
        );
        release_lease(&second);
        assert!(!second.path.exists(), "release propio sí borra");
    }

    #[test]
    fn lease_release_is_compare_and_delete() {
        let key = format!("test|{}", uuid::Uuid::new_v4());
        let lease_a = acquire_lease(&key).expect("acquire A");
        // B "roba" el lease: borra el archivo y adquiere de nuevo.
        std::fs::remove_file(&lease_a.path).unwrap();
        let lease_b = acquire_lease(&key).expect("acquire B tras robo");
        assert!(!lease_still_ours(&lease_a), "A debe detectar que perdió el lease");
        assert!(lease_still_ours(&lease_b));
        // A intenta release → no debe borrar el lock de B.
        release_lease(&lease_a);
        assert!(lease_b.path.exists(), "release viejo no borra lock nuevo");
        assert!(lease_still_ours(&lease_b));
        // B release → borra.
        release_lease(&lease_b);
        assert!(!lease_b.path.exists());
    }

    #[tokio::test]
    async fn lease_renewal_refreshes_file_keeping_epoch() {
        let key = format!("test|{}", uuid::Uuid::new_v4());
        let lease = acquire_lease(&key).expect("acquire");
        let content_before = std::fs::read_to_string(&lease.path).unwrap();
        let (pid_before, epoch_before) = parse_lease_token(&content_before);
        let mtime_before = std::fs::metadata(&lease.path)
            .unwrap()
            .modified()
            .unwrap();
        // Renew cada 40ms; esperar >2 intervalos para ver refrescos.
        let renewal = spawn_lease_renewal_with(&lease, Duration::from_millis(40));
        tokio::time::sleep(Duration::from_millis(150)).await;
        let content_after = std::fs::read_to_string(&lease.path).unwrap();
        let (pid_after, epoch_after) = parse_lease_token(&content_after);
        assert_eq!(pid_before, pid_after, "pid no cambia en renew");
        assert_eq!(epoch_before, epoch_after, "epoch no cambia en renew");
        assert!(
            lease_still_ours(&lease),
            "lease renovado sigue siendo nuestro"
        );
        let mtime_after = std::fs::metadata(&lease.path)
            .unwrap()
            .modified()
            .unwrap();
        assert!(
            mtime_after > mtime_before || content_after != content_before,
            "el renew debe refrescar el archivo (mtime nuevo o timestamp nuevo)"
        );
        // Drop aborta la task: el lease sigue intacto y releaseable.
        drop(renewal);
        release_lease(&lease);
        assert!(!lease.path.exists(), "release tras drop del renewal");
    }

    #[test]
    fn lease_parse_legacy_and_new_format() {
        // Legacy `pid|timestamp` → epoch 0.
        let (pid, epoch) = parse_lease_token("1234|2026-01-01T00:00:00Z");
        assert_eq!(pid, 1234);
        assert_eq!(epoch, 0);
        // Nuevo `pid|timestamp|epoch`.
        let (pid, epoch) = parse_lease_token("1234|2026-01-01T00:00:00Z|7");
        assert_eq!(pid, 1234);
        assert_eq!(epoch, 7);
        // Basura → ceros, no panic.
        let (pid, epoch) = parse_lease_token("garbage");
        assert_eq!(pid, 0);
        assert_eq!(epoch, 0);
    }

    #[test]
    fn backoff_gap_grows_with_prior_attempts() {
        // RESTART_BACKOFF: base 120s, cap 1800s, required_gap(prior)=
        // base*2^(prior-1) — 120s tras el 1er intento, 240s tras el 2do.
        assert_eq!(RESTART_BACKOFF.required_gap(1).as_secs(), 120);
        assert_eq!(RESTART_BACKOFF.required_gap(2).as_secs(), 240);
        assert_eq!(RESTART_BACKOFF.required_gap(3).as_secs(), 480);
        assert_eq!(RESTART_BACKOFF.required_gap(10).as_secs(), 1800); // cap
    }

    #[test]
    fn attempt_times_last_hour_filters_window_and_sorts() {
        let now = chrono::Utc::now();
        let recent_old = (now - chrono::Duration::minutes(50)).to_rfc3339();
        let recent_new = (now - chrono::Duration::minutes(5)).to_rfc3339();
        let stale = (now - chrono::Duration::hours(2)).to_rfc3339();
        let other = now.to_rfc3339();
        let state = RepairState {
            restarts: vec![
                format!("rust-autonomous-sidecar|{}", recent_new),
                format!("rust-autonomous-sidecar|{}", stale),   // >1h → fuera
                format!("rust-autonomous-sidecar|{}", recent_old),
                format!("rust-prediction-sidecar|{}", other),   // otro servicio
                "basura-sin-timestamp".to_string(),             // se ignora
            ],
        };
        let times = service_attempt_times_last_hour(&state, "rust-autonomous-sidecar");
        assert_eq!(times.len(), 2);
        assert!(times[0] < times[1], "ordenados ascendente");
        assert_eq!(times[1], chrono::DateTime::parse_from_rfc3339(&recent_new)
            .unwrap()
            .with_timezone(&chrono::Utc));
    }

    #[test]
    fn restart_entry_format_roundtrip() {
        let mut state = RepairState::default();
        record_restart(&mut state, "rust-prediction-sidecar");
        assert_eq!(state.restarts.len(), 1);
        assert!(state.restarts[0].starts_with("rust-prediction-sidecar|"));
        let parsed: RepairState =
            serde_json::from_str(&serde_json::to_string(&state).unwrap()).unwrap();
        assert_eq!(parsed.restarts.len(), 1);
    }
}
