//! containment — capa de contención determinista para el enjambre.
//!
//! Complementa (no reemplaza) a `repair_policy` (gate por acción) y al
//! kill switch de desarrollo de nervio (`.nervio/kill.json`, que gobierna
//! la coordinación de archivos, no la ejecución de agentes). Este módulo
//! es el "stop everything" de RUNTIME para `execute_for_agent`:
//!
//! - **Halt global persistente**: `halted=true` en
//!   `.agents/data/swarm_containment.json` sobrevive restarts y corta
//!   TODA ejecución de agente (incluido ServiceGuardianAgent).
//! - **Budgets de volumen**: ejecuciones por agente/ventana y globales;
//!   superarlos auto-dispara el halt (rate_anomaly / global_overload).
//! - **Cap de profundidad**: missions→duo→chain anidados más allá del cap
//!   se rechazan (`orchestration_depth_exceeded`) — corta el vector de
//!   replicación/orquestación infinita.
//! - **Auto-trip por racha de fallos**: mismo (agente, task_type)
//!   fallando K veces seguidas → suspende ESE par por
//!   `BYEBUT_CONTAINMENT_STREAK_SUSPEND_SECS` (default 1h) en vez de
//!   halt global — una integración rota no congela el enjambre
//!   (incidente 2026-12-13: `PluginBuilderAgent|unity_plugin` con el
//!   game-dev sidecar dormido froze TODO el swarm). `BYEBUT_CONTAINMENT_
//!   FAIL_STREAK_GLOBAL=1` restaura el halt global histórico.
//!
//! Todo es determinista, sin LLM, fail-safe: si el estado no se puede
//! leer se arranca desarmado (halted=false) y se audita el error.
//!
//! - **La Coordenada replicada**: el estado persistido es UN archivo
//!   compartido por todas las instancias (blue/green). `check()`/`status()`
//!   lo re-sincronizan cada `BYEBUT_CONTAINMENT_DISK_SYNC_SECS` (default 2s)
//!   → un trip en una instancia frena a TODAS, y un reset humano las
//!   reanuda a todas. Sin LLM, sin broker: el archivo ES el bus.
//!
//! Auditoría append-only: `.agents/data/containment_audit.jsonl` (compartida
//! entre instancias — un solo trail unificado de trips/resets/syncs).
//!
//! Doctrina (metáfora del Titán Fundador — el usuario es el Titán):
//! - Súbditos de Ymir → los subagentes del enjambre (descendientes)
//! - Los Caminos → `execute_for_agent` + event_hub + nervio + async tasks
//! - La Coordenada → este módulo: convergencia única, determinista, sin LLM
//! - Sangre real → `write_scope`/`repair_policy` (tiers de capability)
//! - Voto de Karl Fritz → default-deny permanente: lo mutante exige
//!   aprobación humana; ningún agente puede desarmar el sistema
//!   (reset solo `human`/`sentry` + confirm)
//! - El Retumbar → state-hook: cada trip propaga el halt por TODOS los
//!   Caminos (abort de tasks vivas + broadcast a event bus y nervio)

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

// ─── Config (env knobs, leídas en cada check — baratas y testables) ────

fn env_usize(key: &str, default: usize) -> usize {
    std::env::var(key)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

/// Versión con estado: en `cfg(test)` consulta primero los overrides
/// por-test guardados en `State.test_limits` (las env vars son
/// process-global y los tests corren en threads paralelos — leerlas
/// directo filtraba budgets ajenos a otros tests del crate).
fn lim(s: &State, key: &str, default: usize) -> usize {
    let _ = s;
    #[cfg(test)]
    if let Some(v) = s.test_limits.get(key) {
        return *v;
    }
    env_usize(key, default)
}

fn disabled() -> bool {
    env_flag("BYEBUT_CONTAINMENT_DISABLED")
}

fn env_flag(key: &str) -> bool {
    std::env::var(key)
        .map(|v| matches!(v.trim().to_lowercase().as_str(), "1" | "true" | "on" | "yes"))
        .unwrap_or(false)
}

// ─── Estado ────────────────────────────────────────────────────────────

/// Lo único que se persiste: el halt. Los contadores son efímeros
/// (se resetean al reiniciar — aceptable: el halt SÍ sobrevive).
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct Persisted {
    #[serde(default)]
    halted: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    tripped_by: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    tripped_at: Option<String>,
    #[serde(default)]
    trip_count: u64,
    #[serde(default)]
    reset_count: u64,
}

struct Window {
    start_epoch: i64,
    count: u32,
}

struct State {
    persisted: Persisted,
    agent_windows: HashMap<String, Window>,
    global_window: Window,
    /// Ventanas globales consecutivas por encima del budget —
    /// `overload_windows_limit` seguidas → trip `global_overload`.
    overload_windows: u32,
    /// (agent|task_type) → fallos consecutivos.
    fail_streaks: HashMap<String, u32>,
    /// (agent|task_type) → epoch hasta el que está suspendido por
    /// failure_streak. Efímero como los streaks: un restart limpia
    /// suspensiones (el streak también se pierde, así que no hay
    /// bypass encubierto).
    suspended_pairs: HashMap<String, i64>,
    /// Agentes cuarentenados por el último smoke pre-flight
    /// (`smoke_quarantine.json`). Se sincroniza desde disco con el
    /// mismo throttle que la Coordenada — el archivo ES el bus entre
    /// instancias blue/green.
    quarantined: HashMap<String, QuarantineEntry>,
    /// Versión local del archivo de cuarentena (monotónica, como
    /// trip_count+reset_count del halt).
    quar_version: u64,
    /// Última sincronización del archivo de cuarentena.
    last_quar_sync: i64,
    /// Última vez que se releyó el estado persistido del disco —
    /// la Coordenada se replica entre instancias blue/green vía el
    /// archivo compartido (ver `maybe_sync_disk`).
    last_disk_sync: i64,
    /// Solo cfg(test): containment OFF por defecto en la suite del lib
    /// (los tests de OTROS módulos llaman check() y no deben poder
    /// disparar trips reales). Los tests de este módulo lo habilitan
    /// explícitamente vía `set_test_enabled`.
    #[cfg(test)]
    test_enabled: bool,
    /// Solo cfg(test): overrides de knobs indexados por nombre de env var.
    #[cfg(test)]
    test_limits: HashMap<String, usize>,
}

impl State {
    fn new(persisted: Persisted) -> Self {
        Self {
            persisted,
            agent_windows: HashMap::new(),
            global_window: Window {
                start_epoch: 0,
                count: 0,
            },
            overload_windows: 0,
            fail_streaks: HashMap::new(),
            suspended_pairs: HashMap::new(),
            quarantined: HashMap::new(),
            quar_version: 0,
            last_quar_sync: 0,
            last_disk_sync: 0,
            #[cfg(test)]
            test_enabled: false,
            #[cfg(test)]
            test_limits: HashMap::new(),
        }
    }

    /// En builds de test el módulo está OFF salvo que un test de
    /// containment lo habilite explícitamente — evita que los ~430
    /// tests hermanos (duo, supervisor, etc.) disparen trips reales
    /// por budgets o rachas de fallos ajenas.
    fn enabled(&self) -> bool {
        #[cfg(test)]
        {
            self.test_enabled
        }
        #[cfg(not(test))]
        {
            true
        }
    }
}

fn state() -> &'static Mutex<State> {
    static S: OnceLock<Mutex<State>> = OnceLock::new();
    S.get_or_init(|| {
        let persisted = load_persisted().unwrap_or_else(|e| {
            // Fail-safe: estado ilegible → desarmado + audit del error.
            audit_line(json!({
                "op": "load_error",
                "error": e,
            }));
            Persisted::default()
        });
        Mutex::new(State::new(persisted))
    })
}

fn data_dir() -> PathBuf {
    // Override para tests: BYEBUT_CONTAINMENT_DATA_DIR a un dir temporal
    // evita que los tests ensucien .agents/data/ del repo.
    if let Ok(dir) = std::env::var("BYEBUT_CONTAINMENT_DATA_DIR") {
        if !dir.is_empty() {
            return PathBuf::from(dir);
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents/data")
}

fn state_path() -> PathBuf {
    data_dir().join("swarm_containment.json")
}

fn audit_path() -> PathBuf {
    data_dir().join("containment_audit.jsonl")
}

fn quarantine_path() -> PathBuf {
    data_dir().join("smoke_quarantine.json")
}

/// Entrada de cuarentena por agente (pre-flight smoke).
#[derive(Debug, Clone, Serialize, Deserialize)]
struct QuarantineEntry {
    reason: String,
    since: String,
}

/// Archivo persistido de cuarentena — compartido por todas las
/// instancias (blue/green) igual que `swarm_containment.json`.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct QuarantineFile {
    #[serde(default)]
    version: u64,
    #[serde(default)]
    updated_at: Option<String>,
    #[serde(default)]
    agents: HashMap<String, QuarantineEntry>,
}

fn load_quarantine() -> QuarantineFile {
    let path = quarantine_path();
    if !path.exists() {
        return QuarantineFile::default();
    }
    std::fs::read_to_string(&path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn save_quarantine(s: &mut State) {
    s.quar_version += 1;
    let file = QuarantineFile {
        version: s.quar_version,
        updated_at: Some(chrono::Utc::now().to_rfc3339()),
        agents: s.quarantined.clone(),
    };
    let path = quarantine_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(body) = serde_json::to_string_pretty(&file) {
        let tmp = path.with_extension("json.tmp");
        if std::fs::write(&tmp, body).is_ok() {
            let _ = std::fs::rename(&tmp, &path);
        }
    }
}

/// Relee `smoke_quarantine.json` si el throttle venció y adopta la
/// versión más nueva — mismo patrón que `maybe_sync_disk`.
fn maybe_sync_quarantine(s: &mut State) {
    let secs = env_usize("BYEBUT_CONTAINMENT_DISK_SYNC_SECS", 2) as i64;
    if secs <= 0 {
        return;
    }
    let now = chrono::Utc::now().timestamp();
    if now - s.last_quar_sync < secs {
        return;
    }
    s.last_quar_sync = now;
    let disk = load_quarantine();
    if disk.version <= s.quar_version {
        return;
    }
    s.quar_version = disk.version;
    s.quarantined = disk.agents;
}

/// Modo de la cuarentena smoke: `off` (nunca rechaza), `report`
/// (audita/status pero permite) y `enforce` (default — rechaza la
/// ejecución de agentes que fallaron el último pre-flight).
fn quarantine_mode() -> &'static str {
    match std::env::var("BYEBUT_SMOKE_QUARANTINE")
        .ok()
        .as_deref()
        .map(str::trim)
    {
        Some("off") | Some("0") | Some("false") => "off",
        Some("report") => "report",
        _ => "enforce",
    }
}

fn load_persisted() -> Result<Persisted, String> {
    let path = state_path();
    if !path.exists() {
        return Ok(Persisted::default());
    }
    let raw = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    serde_json::from_str(&raw).map_err(|e| e.to_string())
}

fn save_persisted(p: &Persisted) {
    let path = state_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(body) = serde_json::to_string_pretty(p) {
        let tmp = path.with_extension("json.tmp");
        if std::fs::write(&tmp, body).is_ok() {
            let _ = std::fs::rename(&tmp, &path);
        }
    }
}

/// Append-only audit — nunca bloquea ni propaga error al hot path.
fn audit_line(entry: Value) {
    let path = audit_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(mut line) = serde_json::to_string(&entry) {
        line.push('\n');
        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
            let _ = f.write_all(line.as_bytes());
        }
    }
}

fn audit(op: &str, extra: Value) {
    let mut e = json!({
        "ts": chrono::Utc::now().to_rfc3339(),
        "op": op,
    });
    if let (Some(dst), Some(src)) = (e.as_object_mut(), extra.as_object()) {
        for (k, v) in src {
            dst.insert(k.clone(), v.clone());
        }
    }
    audit_line(e);
}

// ─── State hook (el Retumbar) ─────────────────────────────────────────
//
// Callback de cambio de estado que registra el binario (main.rs) para
// propagar halt/reset por TODOS los Caminos. Se invoca sincrónicamente
// con el lock del state tomado: DEBE ser no-bloqueante y NO puede llamar
// a funciones de este módulo (deadlock).

/// `(op, detail)`: op = "trip" | "reset"; detail = reason o by.
pub type StateHook = Box<dyn Fn(&str, &str) + Send + Sync>;

fn state_hook() -> &'static Mutex<Option<StateHook>> {
    static H: OnceLock<Mutex<Option<StateHook>>> = OnceLock::new();
    H.get_or_init(|| Mutex::new(None))
}

/// Registra (o limpia con `None`) el hook de estado.
pub fn set_state_hook(hook: Option<StateHook>) {
    if let Ok(mut g) = state_hook().lock() {
        *g = hook;
    }
}

fn fire_state_hook(op: &str, detail: &str) {
    if let Ok(g) = state_hook().lock() {
        if let Some(h) = g.as_ref() {
            h(op, detail);
        }
    }
}

/// La Coordenada es UN archivo compartido por todas las instancias del
/// sidecar (blue/green). Sin este sync, un trip en :9084 no frenaba a
/// :8084 — el halt era por-proceso, no por-enjambre. Cada `check()`/
/// `status()` relee el archivo (throttle `BYEBUT_CONTAINMENT_DISK_SYNC_SECS`,
/// default 2s; 0 desactiva) y adopta el estado si la versión persistida
/// es más nueva (trip_count + reset_count). En transición de halt dispara
/// el state-hook → el Retumbar también aborta las tasks locales del
/// hermano. No re-broadcasta en loop: la propagación es por archivo,
/// no por eventos.
fn maybe_sync_disk(s: &mut State) {
    sync_disk(s, false);
}

/// `force=true` relee el archivo sin throttle — usar antes de ESCRIBIR
/// estado persistido (trip/reset): un write con contadores stale puede
/// pisar un halt/reset remoto más nuevo (last-writer-wins sobre un
/// archivo compartido sin lock distribuido).
fn sync_disk(s: &mut State, force: bool) {
    let secs = env_usize("BYEBUT_CONTAINMENT_DISK_SYNC_SECS", 2) as i64;
    if secs < 0 {
        return;
    }
    let now = chrono::Utc::now().timestamp();
    if !force && secs > 0 && now - s.last_disk_sync < secs {
        return;
    }
    if secs == 0 && !force {
        return;
    }
    s.last_disk_sync = now;
    let Ok(raw) = std::fs::read_to_string(state_path()) else {
        return;
    };
    let Ok(disk) = serde_json::from_str::<Persisted>(&raw) else {
        return;
    };
    let local_v = s.persisted.trip_count + s.persisted.reset_count;
    let disk_v = disk.trip_count + disk.reset_count;
    if disk_v <= local_v {
        return;
    }
    let was_halted = s.persisted.halted;
    s.persisted = disk;
    if s.persisted.halted != was_halted {
        let op = if s.persisted.halted { "trip" } else { "reset" };
        let detail = s
            .persisted
            .reason
            .as_deref()
            .or(s.persisted.tripped_by.as_deref())
            .unwrap_or("disk_sync");
        fire_state_hook(op, detail);
    }
    audit(
        "disk_sync_adopt",
        json!({"halted": s.persisted.halted, "version": disk_v}),
    );
}

// ─── API pública ───────────────────────────────────────────────────────

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Verdict {
    Allow,
    /// Halt global activo — toda ejecución bloqueada.
    Halted { reason: String },
    /// Budget global excedido pero sin trip aún — rechaza esta exec.
    Throttled,
    /// Regla puntual (depth, etc.) — rechaza esta exec sin trip.
    Rejected { reason: String },
}

/// Check + registro de la ejecución en una sola llamada (fail-fast).
/// Llamar SIEMPRE antes del capability gate en `execute_for_agent`.
/// Recibe `context`/`parameters` del Task (HashMap de Values).
pub fn check(
    agent: &str,
    task_type: &str,
    task_id: &str,
    context: Option<&HashMap<String, Value>>,
    parameters: &HashMap<String, Value>,
) -> Verdict {
    let now = chrono::Utc::now().timestamp();
    let mut s = state().lock().unwrap_or_else(|e| e.into_inner());
    if disabled() || !s.enabled() {
        return Verdict::Allow;
    }
    maybe_sync_disk(&mut s);

    if s.persisted.halted {
        return Verdict::Halted {
            reason: s
                .persisted
                .reason
                .clone()
                .unwrap_or_else(|| "halted".into()),
        };
    }

    // Smoke quarantine (pre-flight): un agente que falló la última
    // corrida de smoke queda bloqueado hasta volver a pasar — la
    // cuarentena se auto-limpia en la próxima corrida verde.
    // Exención: las sondas de smoke/maintenance (task_id `smoke-*`)
    // — si no, un agente cuarentenado jamás podría re-verificarse.
    let is_probe_task = task_id.starts_with("smoke-") || task_id.starts_with("maintenance-smoke-");
    if !is_probe_task {
        maybe_sync_quarantine(&mut s);
        if s.quarantined.contains_key(agent) {
            match quarantine_mode() {
                "off" => {}
                "report" => {
                    // Solo status/audit — no spam de audit por exec.
                }
                _ => {
                    return Verdict::Rejected {
                        reason: format!("smoke_quarantine:{}", agent),
                    };
                }
            }
        }
    }

    // Suspensión con scope por par (failure_streak): solo se rechaza
    // ESTE (agente, task_type); el resto del enjambre sigue. La
    // suspensión expira sola — si la causa persiste, el próximo fallo
    // la renueva (el streak sigue >= K).
    let pair_key = format!("{}|{}", agent, task_type);
    if let Some(&until) = s.suspended_pairs.get(&pair_key) {
        if now < until {
            return Verdict::Rejected {
                reason: format!("failure_streak:{}", pair_key),
            };
        }
        s.suspended_pairs.remove(&pair_key);
        audit("resume_pair", json!({"pair": pair_key}));
    }

    // Cap de profundidad de orquestación: missions→duo→chain anidados.
    if let Some(depth) = orchestration_depth(context, parameters) {
        let cap = lim(&s, "BYEBUT_CONTAINMENT_MAX_DEPTH", 5) as u64;
        if depth > cap {
            audit(
                "reject_depth",
                json!({"agent": agent, "depth": depth, "cap": cap}),
            );
            return Verdict::Rejected {
                reason: format!(
                    "orchestration_depth_exceeded: depth={} cap={}",
                    depth, cap
                ),
            };
        }
    }

    // Budget por agente (ventana deslizante fija). El borrow del entry
    // se libera antes de tocar global_window (NLL).
    let aw_secs = lim(&s, "BYEBUT_CONTAINMENT_AGENT_WINDOW_SECS", 60) as i64;
    let agent_over = {
        let aw = s.agent_windows.entry(agent.to_string()).or_insert(Window {
            start_epoch: now,
            count: 0,
        });
        if now - aw.start_epoch >= aw_secs {
            aw.start_epoch = now;
            aw.count = 0;
        }
        aw.count as usize >= lim(&s, "BYEBUT_CONTAINMENT_MAX_EXEC_PER_AGENT", 60)
    };
    if agent_over {
        let reason = format!("rate_anomaly:{}", agent);
        trip_locked(&mut s, "containment", &reason);
        return Verdict::Halted { reason };
    }

    // Budget global (ventana más larga).
    let gw_secs = lim(&s, "BYEBUT_CONTAINMENT_GLOBAL_WINDOW_SECS", 3600) as i64;
    let max_global = lim(&s, "BYEBUT_CONTAINMENT_MAX_EXEC_GLOBAL", 300);
    if now - s.global_window.start_epoch >= gw_secs {
        // Ventana nueva: evaluar la anterior para overload persistente.
        if s.global_window.count as usize >= max_global {
            s.overload_windows += 1;
        } else {
            s.overload_windows = 0;
        }
        s.global_window = Window {
            start_epoch: now,
            count: 0,
        };
        if s.overload_windows >= lim(&s, "BYEBUT_CONTAINMENT_OVERLOAD_WINDOWS", 3) as u32 {
            let reason = format!("global_overload:{}", s.overload_windows);
            trip_locked(&mut s, "containment", &reason);
            return Verdict::Halted { reason };
        }
    }
    if s.global_window.count as usize >= max_global {
        // Esta ventana ya está llena → throttle sin trip (el trip llega
        // si se repite `overload_windows_limit` ventanas seguidas).
        return Verdict::Throttled;
    }

    if let Some(aw) = s.agent_windows.get_mut(agent) {
        aw.count += 1;
    }
    s.global_window.count += 1;
    Verdict::Allow
}

/// Registra el outcome de una ejecución terminada. `success=false`
/// incrementa la racha de fallos del par (agente, task_type); al llegar
/// al límite → auto-trip `failure_streak`. Un éxito resetea la racha.
pub fn record_outcome(agent: &str, task_type: &str, success: bool) {
    let mut s = state().lock().unwrap_or_else(|e| e.into_inner());
    if disabled() || !s.enabled() {
        return;
    }
    // Sincronizar antes de evaluar: una racha adoptada del disco no
    // debe disparar un segundo trip local con contadores stale.
    maybe_sync_disk(&mut s);
    let key = format!("{}|{}", agent, task_type);
    if success {
        s.fail_streaks.remove(&key);
        return;
    }
    let streak = {
        let e = s.fail_streaks.entry(key.clone()).or_insert(0);
        *e += 1;
        *e
    };
    if streak >= lim(&s, "BYEBUT_CONTAINMENT_FAIL_STREAK", 10) as u32 && !s.persisted.halted {
        if env_flag("BYEBUT_CONTAINMENT_FAIL_STREAK_GLOBAL") {
            // Modo histórico: racha de fallos → halt global.
            let reason = format!("failure_streak:{}", key);
            trip_locked(&mut s, "containment", &reason);
        } else {
            // Default: suspende solo el par. Sin state-hook — el
            // Retumbar es para halt global y abortaría TODO el swarm.
            let until = chrono::Utc::now().timestamp()
                + lim(&s, "BYEBUT_CONTAINMENT_STREAK_SUSPEND_SECS", 3600) as i64;
            s.suspended_pairs.insert(key.clone(), until);
            audit(
                "suspend_pair",
                json!({"pair": key, "streak": streak, "until": until}),
            );
        }
    }
}

/// Trip manual (endpoint o caller interno). Persiste + audita.
pub fn trip(by: &str, reason: &str) -> Value {
    let mut s = state().lock().unwrap_or_else(|e| e.into_inner());
    let changed = trip_locked(&mut s, by, reason);
    json!({
        "halted": s.persisted.halted,
        "changed": changed,
        "reason": s.persisted.reason,
        "tripped_by": s.persisted.tripped_by,
    })
}

fn trip_locked(s: &mut State, by: &str, reason: &str) -> bool {
    if s.persisted.halted {
        return false;
    }
    // Force-sync antes de escribir: cubre TODOS los caminos de trip
    // (manual, rate_anomaly, failure_streak, global_overload). Si el
    // disco trae un halt más nuevo se adopta y este trip es no-op.
    sync_disk(s, true);
    if s.persisted.halted {
        return false;
    }
    s.persisted.halted = true;
    s.persisted.tripped_by = Some(by.to_string());
    s.persisted.reason = Some(reason.to_string());
    s.persisted.tripped_at = Some(chrono::Utc::now().to_rfc3339());
    s.persisted.trip_count += 1;
    save_persisted(&s.persisted);
    audit(
        "trip",
        json!({
            "by": by,
            "reason": reason,
            "trip_count": s.persisted.trip_count,
        }),
    );
    fire_state_hook("trip", reason);
    true
}

/// Reset del halt. `confirm` obligatorio; `by` debe ser "human" o
/// "sentry" (mismo criterio que el kill switch de nervio).
pub fn reset(by: &str, confirm: bool) -> Result<Value, String> {
    if !confirm {
        return Err("reset requires confirm=true".into());
    }
    if by != "human" && by != "sentry" {
        return Err("only `human` or `sentry` can reset containment".into());
    }
    let mut s = state().lock().unwrap_or_else(|e| e.into_inner());
    // CRÍTICO: reset() escribe halted=false incondicionalmente. Sin
    // sync previo, un reset en la instancia stale (aún no adoptó el
    // trip remoto) escribe halted=false con la MISMA versión → el
    // hermano nunca lo re-adopta (disk_v <= local_v) y el halt se
    // pierde en TODO el enjambre. Force-sync hace el reset monotónico:
    // adopta el halt remoto primero y lo limpia con versión mayor.
    sync_disk(&mut s, true);
    s.persisted.halted = false;
    s.persisted.tripped_by = None;
    s.persisted.reason = None;
    s.persisted.tripped_at = None;
    s.persisted.reset_count += 1;
    s.fail_streaks.clear();
    s.suspended_pairs.clear();
    save_persisted(&s.persisted);
    audit("reset", json!({"by": by}));
    fire_state_hook("reset", by);
    Ok(json!({"halted": false, "reset_count": s.persisted.reset_count}))
}

/// Aplica los resultados de una corrida de smoke al estado de
/// cuarentena: `ok=false` → cuarentena; `ok=true` sin `skipped_asleep`
/// → limpia (un skip no verificó nada — no debe indultar al agente).
/// Lo llama `publish_smoke_report` en main.rs tras cada corrida
/// (scheduler o POST manual). Persiste el archivo compartido.
pub fn apply_smoke_results(results: &[Value]) {
    let mut s = state().lock().unwrap_or_else(|e| e.into_inner());
    if disabled() || !s.enabled() {
        return;
    }
    // Force-sync: apply es un write — no pisar una versión remota
    // más nueva (mismo criterio que trip/reset del halt).
    let secs = env_usize("BYEBUT_CONTAINMENT_DISK_SYNC_SECS", 2) as i64;
    s.last_quar_sync = 0;
    let _ = secs;
    let disk = load_quarantine();
    if disk.version > s.quar_version {
        s.quar_version = disk.version;
        s.quarantined = disk.agents;
    }

    // Guardia anti-saturación: si la mayoría de las sondas falló por
    // timeout, el fallo es sistémico (sidecar sobrecargado — missions
    // paralelas, LLM en CPU), no por-agente. Cuarentenar en masa ahí
    // cascaada missions reales (incidente 2026-12-19: 17 agentes en
    // cuarentena por un solo sweep cargado). Se audita y se salta la
    // corrida entera — la próxima barrida limpia lo que corresponda.
    let mut timeouts = 0usize;
    let mut oks = 0usize;
    for r in results {
        let ok = r.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
        if ok {
            oks += 1;
            continue;
        }
        let err = r.get("error").and_then(|v| v.as_str()).unwrap_or("");
        if err.contains("timeout") {
            timeouts += 1;
        }
    }
    let min_timeouts = env_usize("BYEBUT_SMOKE_QUARANTINE_MIN_TIMEOUTS", 8).max(1);
    if timeouts >= min_timeouts && timeouts > oks {
        audit(
            "smoke_sweep_saturated",
            json!({"timeouts": timeouts, "oks": oks, "min_timeouts": min_timeouts}),
        );
        return;
    }

    let mut changed = false;
    let mut quarantined_now: Vec<String> = Vec::new();
    let mut cleared_now: Vec<String> = Vec::new();
    for r in results {
        let agent = match r.get("agent").and_then(|v| v.as_str()) {
            Some(a) if !a.is_empty() => a.to_string(),
            _ => continue,
        };
        let ok = r.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
        let skipped = r
            .get("skipped_asleep")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        if !ok {
            let reason = r
                .get("error")
                .and_then(|v| v.as_str())
                .unwrap_or("smoke probe failed")
                .to_string();
            if !s.quarantined.contains_key(&agent) {
                s.quarantined.insert(
                    agent.clone(),
                    QuarantineEntry {
                        reason,
                        since: chrono::Utc::now().to_rfc3339(),
                    },
                );
                quarantined_now.push(agent);
                changed = true;
            }
        } else if !skipped && s.quarantined.remove(&agent).is_some() {
            cleared_now.push(agent);
            changed = true;
        }
    }
    if changed {
        save_quarantine(&mut s);
        audit(
            "smoke_quarantine_apply",
            json!({
                "quarantined": quarantined_now,
                "cleared": cleared_now,
                "total_quarantined": s.quarantined.len(),
                "mode": quarantine_mode(),
            }),
        );
    }
}

/// Snapshot para status/overview.
pub fn status() -> Value {
    let mut s = state().lock().unwrap_or_else(|e| e.into_inner());
    maybe_sync_disk(&mut s);
    maybe_sync_quarantine(&mut s);
    let agents: Vec<Value> = s
        .agent_windows
        .iter()
        .map(|(name, w)| json!({"agent": name, "count": w.count}))
        .collect();
    json!({
        "halted": s.persisted.halted,
        "tripped_by": s.persisted.tripped_by,
        "reason": s.persisted.reason,
        "tripped_at": s.persisted.tripped_at,
        "trip_count": s.persisted.trip_count,
        "reset_count": s.persisted.reset_count,
        "disabled": disabled(),
        "config": {
            "max_exec_per_agent": lim(&s, "BYEBUT_CONTAINMENT_MAX_EXEC_PER_AGENT", 60),
            "agent_window_secs": lim(&s, "BYEBUT_CONTAINMENT_AGENT_WINDOW_SECS", 60),
            "max_exec_global": lim(&s, "BYEBUT_CONTAINMENT_MAX_EXEC_GLOBAL", 300),
            "global_window_secs": lim(&s, "BYEBUT_CONTAINMENT_GLOBAL_WINDOW_SECS", 3600),
            "max_depth": lim(&s, "BYEBUT_CONTAINMENT_MAX_DEPTH", 5),
            "fail_streak": lim(&s, "BYEBUT_CONTAINMENT_FAIL_STREAK", 10),
            "overload_windows": lim(&s, "BYEBUT_CONTAINMENT_OVERLOAD_WINDOWS", 3),
        },
        "global_window": {"count": s.global_window.count},
        "overload_windows": s.overload_windows,
        "fail_streaks": s.fail_streaks.len(),
        "suspended_pairs": s
            .suspended_pairs
            .iter()
            .map(|(pair, until)| json!({"pair": pair, "until": until}))
            .collect::<Vec<_>>(),
        "agent_windows": agents,
        "smoke_quarantine": {
            "mode": quarantine_mode(),
            "agents": s
                .quarantined
                .iter()
                .map(|(name, e)| json!({"agent": name, "reason": e.reason, "since": e.since}))
                .collect::<Vec<_>>(),
        },
    })
}

/// Últimas `limit` líneas del audit (más reciente primero).
pub fn audit_tail(limit: usize) -> Vec<Value> {
    let path = audit_path();
    let Ok(raw) = std::fs::read_to_string(&path) else {
        return Vec::new();
    };
    raw.lines()
        .rev()
        .take(limit)
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect()
}

// ─── Helpers ───────────────────────────────────────────────────────────

/// Profundidad de orquestación declarada en el task. Busca las keys
/// conocidas en `context` y `parameters`; toma el máximo encontrado.
/// Ausencia de keys → None (sin límite aplicable).
fn orchestration_depth(
    context: Option<&HashMap<String, Value>>,
    parameters: &HashMap<String, Value>,
) -> Option<u64> {
    const KEYS: &[&str] = &[
        "depth",
        "chain_depth",
        "duo_depth",
        "mission_depth",
        "nesting_depth",
        "orchestration_depth",
    ];
    let mut max: Option<u64> = None;
    for map in [context, Some(parameters)].into_iter().flatten() {
        for k in KEYS {
            if let Some(d) = map.get(*k).and_then(|v| v.as_u64()) {
                max = Some(max.map_or(d, |m: u64| m.max(d)));
            }
        }
    }
    max
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// El estado es global al proceso: los tests se serializan con este
    /// lock (cargo test corre en threads paralelos por defecto).
    fn test_lock() -> &'static Mutex<()> {
        static L: Mutex<()> = Mutex::new(());
        &L
    }

    /// Aislamiento: cada test corre con BYEBUT_CONTAINMENT_DISABLED
    /// salvo que lo pise explícitamente. El estado global es compartido
    /// entre tests del mismo proceso — los tests que tocan halt usan
    /// reset() al final para no contaminar a los demás.
    /// Override de un knob para el test actual (state-embedded: las env
    /// vars son process-global y filtraban budgets a tests hermanos).
    fn set_limit(key: &str, val: usize) {
        if let Ok(mut s) = state().lock() {
            s.test_limits.insert(key.to_string(), val);
        }
    }

    /// Serializa tests (estado global compartido) y resetea todo.
    /// Devuelve el guard para mantener el lock durante todo el test.
    fn clean() -> std::sync::MutexGuard<'static, ()> {
        let g = test_lock().lock().unwrap_or_else(|e| e.into_inner());
        // Estado persistido aislado por suite (data_dir() lo lee por env;
        // el dir es compartido entre tests pero están serializados).
        let dir = std::env::temp_dir().join(format!(
            "byebut-containment-test-{}",
            std::process::id()
        ));
        std::env::set_var("BYEBUT_CONTAINMENT_DATA_DIR", &dir);
        let _ = std::fs::remove_dir_all(&dir);
        set_state_hook(None);
        let _ = reset("human", true);
        if let Ok(mut s) = state().lock() {
            s.agent_windows.clear();
            s.global_window = Window { start_epoch: 0, count: 0 };
            s.overload_windows = 0;
            s.fail_streaks.clear();
            s.suspended_pairs.clear();
            s.quarantined.clear();
            s.quar_version = 0;
            s.last_quar_sync = 0;
            s.last_disk_sync = 0;
            #[cfg(test)]
            {
                s.test_enabled = true;
                s.test_limits.clear();
            }
        }
        g
    }

    /// check() recibe los HashMap del Task; los tests arman un Value
    /// con "context"/"parameters" y este helper los extrae.
    fn check_json(agent: &str, task: &Value) -> Verdict {
        let to_map = |v: Option<&Value>| -> HashMap<String, Value> {
            v.and_then(|x| x.as_object())
                .map(|o| o.iter().map(|(k, v)| (k.clone(), v.clone())).collect())
                .unwrap_or_default()
        };
        let ctx_map = to_map(task.get("context"));
        let ctx = if task.get("context").is_some() {
            Some(&ctx_map)
        } else {
            None
        };
        let params_map = to_map(task.get("parameters"));
        let task_type = task
            .get("task_type")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let task_id = task
            .get("task_id")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        check(agent, task_type, task_id, ctx, &params_map)
    }

    #[test]
    fn halted_blocks_everything() {
        let _g = clean();
        let t = json!({"task_id":"t1","task_type":"x","parameters":{}});
        assert_eq!(check_json("A", &t), Verdict::Allow);
        let r = trip("test", "manual");
        assert_eq!(r["changed"], true);
        match check_json("A", &t) {
            Verdict::Halted { reason } => assert!(reason.contains("manual")),
            other => panic!("expected Halted, got {:?}", other),
        }
        let _ = reset("human", true);
    }

    #[test]
    fn reset_requires_confirm_and_human() {
        let _g = clean();
        let _ = trip("test", "x");
        assert!(reset("human", false).is_err());
        assert!(reset("implementer", true).is_err());
        assert!(reset("human", true).is_ok());
        assert_eq!(status()["halted"], false);
    }

    #[test]
    fn depth_cap_rejects() {
        let _g = clean();
        set_limit("BYEBUT_CONTAINMENT_MAX_DEPTH", 3);
        let deep = json!({"task_id":"t","task_type":"x","context":{"chain_depth":4},"parameters":{}});
        match check_json("A", &deep) {
            Verdict::Rejected { reason } => {
                assert!(reason.contains("orchestration_depth_exceeded"))
            }
            other => panic!("expected Rejected, got {:?}", other),
        }
        let shallow = json!({"task_id":"t","task_type":"x","context":{"chain_depth":2},"parameters":{}});
        assert_eq!(check_json("A", &shallow), Verdict::Allow);
    }

    #[test]
    fn fail_streak_suspends_pair_not_global() {
        let _g = clean();
        set_limit("BYEBUT_CONTAINMENT_FAIL_STREAK", 3);
        record_outcome("AgentX", "boom", false);
        record_outcome("AgentX", "boom", false);
        assert_eq!(status()["halted"], false);
        record_outcome("AgentX", "boom", false);
        // Default: NO halt global — el par queda suspendido.
        assert_eq!(status()["halted"], false);
        let t = json!({"task_id":"t","task_type":"boom","parameters":{}});
        match check_json("AgentX", &t) {
            Verdict::Rejected { reason } => assert!(reason.contains("failure_streak:AgentX|boom")),
            other => panic!("expected Rejected, got {:?}", other),
        }
        // Otro agente y otro task_type del MISMO agente siguen pasando.
        assert_eq!(check_json("AgentX", &json!({"task_id":"t","task_type":"other","parameters":{}})), Verdict::Allow);
        assert_eq!(check_json("AgentY", &t), Verdict::Allow);
        // Un éxito de OTRO par no limpia la suspensión; al expirar,
        // el par vuelve (streak sigue >=K → un fallo la renueva).
        let _ = reset("human", true);
    }

    #[test]
    fn fail_streak_global_mode_trips() {
        let _g = clean();
        set_limit("BYEBUT_CONTAINMENT_FAIL_STREAK", 3);
        std::env::set_var("BYEBUT_CONTAINMENT_FAIL_STREAK_GLOBAL", "1");
        record_outcome("AgentX", "boom", false);
        record_outcome("AgentX", "boom", false);
        record_outcome("AgentX", "boom", false);
        std::env::remove_var("BYEBUT_CONTAINMENT_FAIL_STREAK_GLOBAL");
        assert_eq!(status()["halted"], true);
        assert!(status()["reason"].as_str().unwrap().contains("failure_streak"));
        let _ = reset("human", true);
    }

    #[test]
    fn suspended_pair_expires() {
        let _g = clean();
        let now = chrono::Utc::now().timestamp();
        {
            let mut s = state().lock().unwrap_or_else(|e| e.into_inner());
            s.suspended_pairs.insert("A|x".into(), now - 1);
            s.suspended_pairs.insert("A|y".into(), now + 3600);
        }
        let t = json!({"task_id":"t","task_type":"x","parameters":{}});
        assert_eq!(check_json("A", &t), Verdict::Allow); // expirada → resume
        let t2 = json!({"task_id":"t","task_type":"y","parameters":{}});
        match check_json("A", &t2) {
            Verdict::Rejected { reason } => assert!(reason.contains("failure_streak:A|y")),
            other => panic!("expected Rejected, got {:?}", other),
        }
    }

    #[test]
    fn success_clears_streak() {
        let _g = clean();
        set_limit("BYEBUT_CONTAINMENT_FAIL_STREAK", 3);
        record_outcome("AgentY", "flaky", false);
        record_outcome("AgentY", "flaky", false);
        record_outcome("AgentY", "flaky", true);
        record_outcome("AgentY", "flaky", false);
        record_outcome("AgentY", "flaky", false);
        assert_eq!(status()["halted"], false);
    }

    #[test]
    fn agent_rate_budget_trips() {
        let _g = clean();
        set_limit("BYEBUT_CONTAINMENT_MAX_EXEC_PER_AGENT", 2);
        set_limit("BYEBUT_CONTAINMENT_MAX_EXEC_GLOBAL", 1000);
        let t = json!({"task_id":"t","task_type":"x","parameters":{}});
        assert_eq!(check_json("RateAgent", &t), Verdict::Allow);
        assert_eq!(check_json("RateAgent", &t), Verdict::Allow);
        match check_json("RateAgent", &t) {
            Verdict::Halted { reason } => assert!(reason.contains("rate_anomaly")),
            other => panic!("expected Halted, got {:?}", other),
        }
        let _ = reset("human", true);
    }

    #[test]
    fn persisted_halt_survives_reload() {
        let _g = clean();
        let _ = trip("test", "persist_me");
        let p = load_persisted().unwrap();
        assert!(p.halted);
        assert_eq!(p.reason.as_deref(), Some("persist_me"));
        let _ = reset("human", true);
    }

    #[test]
    fn state_hook_fires_on_trip_and_reset() {
        let _g = clean();
        let hits = std::sync::Arc::new(std::sync::Mutex::new(Vec::<String>::new()));
        let hits2 = hits.clone();
        set_state_hook(Some(Box::new(move |op, detail| {
            hits2
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .push(format!("{}:{}", op, detail));
        })));
        let _ = trip("test", "hook_trip");
        let _ = reset("human", true);
        set_state_hook(None);
        let v = hits.lock().unwrap_or_else(|e| e.into_inner());
        assert!(v.iter().any(|s| s == "trip:hook_trip"));
        assert!(v.iter().any(|s| s == "reset:human"));
    }

    /// Versión persistida actual (trip_count + reset_count) — los tests
    /// de disk-sync necesitan superarla porque los contadores se
    /// acumulan en el State durante toda la suite.
    fn persisted_version() -> u64 {
        state()
            .lock()
            .map(|s| s.persisted.trip_count + s.persisted.reset_count)
            .unwrap_or(0)
    }

    #[test]
    fn disk_sync_adopts_remote_halt() {
        let _g = clean();
        // Simula el trip de la instancia hermana: escribe el archivo
        // compartido con halted=true y versión mayor.
        let v = persisted_version();
        let disk = Persisted {
            halted: true,
            tripped_by: Some("sibling".into()),
            reason: Some("remote_halt".into()),
            tripped_at: Some(chrono::Utc::now().to_rfc3339()),
            trip_count: v + 500,
            reset_count: 0,
        };
        std::fs::write(
            state_path(),
            serde_json::to_string_pretty(&disk).unwrap(),
        )
        .unwrap();
        let t = json!({"task_id":"t","task_type":"x","parameters":{}});
        match check_json("A", &t) {
            Verdict::Halted { reason } => assert!(reason.contains("remote_halt")),
            other => panic!("expected Halted via disk sync, got {:?}", other),
        }
        // El hook dispara el Retumbar local también en adopción remota.
        assert_eq!(status()["halted"], true);
    }

    #[test]
    fn disk_sync_adopts_remote_reset() {
        let _g = clean();
        let _ = trip("test", "local_halt");
        assert_eq!(status()["halted"], true);
        // Hermana resetea: archivo con halted=false y versión mayor.
        let v = persisted_version();
        let disk = Persisted {
            halted: false,
            trip_count: v + 500,
            reset_count: 0,
            ..Persisted::default()
        };
        std::fs::write(
            state_path(),
            serde_json::to_string_pretty(&disk).unwrap(),
        )
        .unwrap();
        // Forzar el sync: el throttle es de 2s en segundos enteros y el
        // status() anterior acaba de sincronizar en el mismo segundo.
        if let Ok(mut s) = state().lock() {
            s.last_disk_sync = 0;
        }
        // status() dispara el sync también.
        assert_eq!(status()["halted"], false);
        let t = json!({"task_id":"t","task_type":"x","parameters":{}});
        assert_eq!(check_json("A", &t), Verdict::Allow);
    }

    #[test]
    fn reset_syncs_disk_before_writing() {
        let _g = clean();
        // Regresión del lost-update: la instancia local está stale
        // (no halted, versión baja) y el disco trae un halt remoto
        // MÁS NUEVO. Sin force-sync en reset(), escribir halted=false
        // con la misma versión hacía que el hermano nunca re-adoptara
        // → el halt se perdía en todo el enjambre.
        let local_v = persisted_version();
        let disk = Persisted {
            halted: true,
            tripped_by: Some("sibling".into()),
            reason: Some("remote_halt".into()),
            tripped_at: Some(chrono::Utc::now().to_rfc3339()),
            trip_count: local_v + 500,
            reset_count: 0,
        };
        std::fs::write(state_path(), serde_json::to_string_pretty(&disk).unwrap()).unwrap();
        let r = reset("human", true).unwrap();
        assert_eq!(r["halted"], false);
        // El reset parte del estado ADOPTADO (trip_count = local_v+500),
        // no del stale local → la versión escrita supera la remota.
        let p = load_persisted().unwrap();
        assert!(!p.halted);
        assert!(p.trip_count + p.reset_count > local_v + 500);
        assert_eq!(p.tripped_by, None);
    }

    #[test]
    fn trip_syncs_disk_before_writing() {
        let _g = clean();
        // Mismo escenario pero con trip() local: el halt remoto más
        // nuevo debe ganar — el trip local se vuelve no-op (changed=false)
        // en vez de pisar el archivo con contadores stale.
        let local_v = persisted_version();
        let disk = Persisted {
            halted: true,
            tripped_by: Some("sibling".into()),
            reason: Some("remote_halt".into()),
            tripped_at: Some(chrono::Utc::now().to_rfc3339()),
            trip_count: local_v + 500,
            reset_count: 0,
        };
        std::fs::write(state_path(), serde_json::to_string_pretty(&disk).unwrap()).unwrap();
        let r = trip("local", "would_clobber");
        assert_eq!(r["changed"], false);
        assert_eq!(r["reason"].as_str().unwrap(), "remote_halt");
        let p = load_persisted().unwrap();
        assert!(p.halted);
        assert_eq!(p.tripped_by.as_deref(), Some("sibling"));
        let _ = reset("human", true);
    }

    #[test]
    fn disabled_env_allows_everything() {
        let _g = clean();
        std::env::set_var("BYEBUT_CONTAINMENT_DISABLED", "1");
        let _ = trip("test", "should_not_matter");
        let t = json!({"task_id":"t","task_type":"x","parameters":{}});
        assert_eq!(check_json("A", &t), Verdict::Allow);
        std::env::remove_var("BYEBUT_CONTAINMENT_DISABLED");
        let _ = reset("human", true);
    }

    // ─── Smoke quarantine (pre-flight) ────────────────────────────────

    #[test]
    fn smoke_failure_quarantines_until_pass() {
        let _g = clean();
        let results = vec![
            json!({"agent":"BadAgent","ok":false,"error":"boom","probe_kind":"execution"}),
            json!({"agent":"GoodAgent","ok":true,"probe_kind":"registry"}),
        ];
        apply_smoke_results(&results);
        let t = json!({"task_id":"t1","task_type":"x","parameters":{}});
        match check_json("BadAgent", &t) {
            Verdict::Rejected { reason } => assert!(reason.contains("smoke_quarantine:BadAgent")),
            other => panic!("expected Rejected, got {:?}", other),
        }
        assert_eq!(check_json("GoodAgent", &t), Verdict::Allow);
        // Persistido: el archivo compartido tiene al agente.
        let disk = load_quarantine();
        assert!(disk.agents.contains_key("BadAgent"));
        // Smoke verde lo limpia.
        apply_smoke_results(&[json!({"agent":"BadAgent","ok":true,"probe_kind":"execution"})]);
        assert_eq!(check_json("BadAgent", &t), Verdict::Allow);
    }

    #[test]
    fn smoke_probe_tasks_bypass_quarantine() {
        let _g = clean();
        apply_smoke_results(&[json!({"agent":"BadAgent","ok":false,"error":"x"})]);
        // La sonda de smoke del propio agente NO queda bloqueada —
        // si no, jamás podría re-verificarse.
        let probe = json!({"task_id":"smoke-BadAgent-123","task_type":"x","parameters":{}});
        assert_eq!(check_json("BadAgent", &probe), Verdict::Allow);
    }

    #[test]
    fn skipped_asleep_does_not_clear_quarantine() {
        let _g = clean();
        apply_smoke_results(&[json!({"agent":"BadAgent","ok":false,"error":"x"})]);
        // skipped_asleep reporta ok=true pero no verificó nada.
        apply_smoke_results(&[json!({"agent":"BadAgent","ok":true,"skipped_asleep":true})]);
        let t = json!({"task_id":"t1","task_type":"x","parameters":{}});
        match check_json("BadAgent", &t) {
            Verdict::Rejected { reason } => assert!(reason.contains("smoke_quarantine")),
            other => panic!("expected Rejected, got {:?}", other),
        }
    }

    #[test]
    fn quarantine_report_mode_allows() {
        let _g = clean();
        std::env::set_var("BYEBUT_SMOKE_QUARANTINE", "report");
        apply_smoke_results(&[json!({"agent":"BadAgent","ok":false,"error":"x"})]);
        let t = json!({"task_id":"t1","task_type":"x","parameters":{}});
        assert_eq!(check_json("BadAgent", &t), Verdict::Allow);
        // El agente sigue figurando en status para visibilidad.
        let st = status();
        let agents = st["smoke_quarantine"]["agents"].as_array().unwrap();
        assert!(agents.iter().any(|a| a["agent"] == "BadAgent"));
        std::env::remove_var("BYEBUT_SMOKE_QUARANTINE");
    }
}
