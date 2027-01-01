//! Power Governor — el organismo que se enciende y apaga por demanda.
//!
//! Fuente única de verdad del estado energético de los servicios del
//! stack. En vez de tener los 11 procesos PM2 + sidecars corriendo 24/7
//! consumiendo CPU/RAM, cada servicio dormible tiene un ciclo de vida:
//!
//! - `active`   — corriendo y con actividad reciente.
//! - `standby`  — corriendo pero idle (último recurso antes de dormir).
//! - `asleep`   — detenido vía `pm2 stop` (0 CPU, 0 RAM del proceso).
//! - `waking`   — `pm2 start` emitido, esperando /health.
//!
//! Modos (`BYEBUT_POWER_MODE`):
//! - `off`     — todo observe-only: status/touch funcionan, nunca duerme.
//! - `monitor` — (default) evalúa idles y LOGUEA qué dormiría, sin actuar.
//!   Sirve para calibrar TTLs contra uso real antes de habilitar `on`.
//! - `on`      — ejecuta sleep/wake reales vía PM2.
//!
//! Reglas duras:
//! - NEVER_SLEEP: Express :3102, Next :3100, este sidecar :8084 (brain
//!   stem — si él muere no hay quien despierte a nadie) y ws-server :8085.
//! - Las sondas (uptime/smoke/maintenance) reportan `asleep`, nunca
//!   `down` — dormir un servicio NO es una falla.
//! - `ensure(service)` es idempotente y barato (~1ms en caliente): es la
//!   puerta de entrada del wake-on-demand (proxy Express y agentes
//!   delegates_http).
//! - Nunca duerme algo que booteó hace < `BYEBUT_POWER_MIN_UPTIME_SECS`
//!   (default 60s) ni algo marcado `waking`.
//!
//! PM2 es la única fuente de lifecycle: `autorestart` revive crashes pero
//! NO un `pm2 stop` manual — por eso sleep = `pm2 stop`, wake =
//! `pm2 start`. Esto evita la doble gestión con ServiceGuardianAgent
//! (que spawnea binarios sueltos — ver su delegación al governor).
//!
//! Env:
//! - `BYEBUT_POWER_MODE`            off|monitor|on (default monitor)
//! - `BYEBUT_POWER_EVAL_SECS`       intervalo del loop de evaluación (30)
//! - `BYEBUT_POWER_IDLE_SECS`       TTL idle global override (900)
//! - `BYEBUT_POWER_MIN_UPTIME_SECS` anti-flap post-boot (60)
//! - `BYEBUT_POWER_WAKE_TIMEOUT_SECS` espera /health post pm2 start (30)
//! - `BYEBUT_POWER_STANDBY_SECS`    umbral para pasar active→standby (300)

use chrono::{DateTime, Local, Timelike};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

// ─── Catálogo de servicios ─────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PowerState {
    Active,
    Standby,
    Asleep,
    Waking,
}

impl PowerState {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Standby => "standby",
            Self::Asleep => "asleep",
            Self::Waking => "waking",
        }
    }
}

/// Spec estática de un servicio gobernable.
struct ServiceSpec {
    /// Nombre canónico (el que usan uptime/guardian/contracts).
    canonical: &'static str,
    /// App PM2 que lo supervisa (`pm2 stop/start <pm2>`).
    pm2_app: &'static str,
    port: u16,
    health_path: &'static str,
    /// Si false → NUNCA se duerme (borde/cerebro).
    dormible: bool,
    /// TTL idle default en segundos (env `BYEBUT_POWER_IDLE_SECS` pisa
    /// todos; `BYEBUT_POWER_IDLE_<NAME>_SECS` pisa uno solo).
    idle_secs: u64,
    /// Aliases aceptados por `ensure`/`touch`/`status` (nombres PM2,
    /// nombres guardian, puertos como string).
    aliases: &'static [&'static str],
}

const SERVICES: &[ServiceSpec] = &[
    // ── NEVER_SLEEP: borde + cerebro ──────────────────────────────────
    ServiceSpec {
        canonical: "express",
        pm2_app: "byebut-api",
        port: 3102,
        health_path: "/health",
        dormible: false,
        idle_secs: 0,
        aliases: &["byebut-api", "3102", "3002"],
    },
    ServiceSpec {
        canonical: "landing-next",
        pm2_app: "byebut-landing",
        port: 3100,
        health_path: "/",
        dormible: false,
        idle_secs: 0,
        aliases: &["byebut-landing", "3100", "3000", "next"],
    },
    ServiceSpec {
        canonical: "rust-autonomous-sidecar",
        pm2_app: "byebut-autonomous-sidecar",
        port: 8084,
        health_path: "/health",
        dormible: false,
        idle_secs: 0,
        aliases: &["byebut-autonomous-sidecar", "8084", "autonomous"],
    },
    ServiceSpec {
        canonical: "ws-server",
        pm2_app: "byebut-ws-server",
        port: 8085,
        health_path: "/health",
        dormible: false,
        idle_secs: 0,
        aliases: &["byebut-ws-server", "8085"],
    },
    // ── Dormibles ─────────────────────────────────────────────────────
    ServiceSpec {
        canonical: "byebut-sidecar",
        pm2_app: "byebut-sidecar-l1",
        port: 8080,
        health_path: "/health",
        dormible: true,
        idle_secs: 1800,
        aliases: &["rust-sidecar", "byebut-sidecar-l1", "sidecar-l1", "8080", "l1"],
    },
    ServiceSpec {
        canonical: "rust-media-sidecar",
        pm2_app: "byebut-media-sidecar",
        port: 8083,
        health_path: "/health",
        dormible: true,
        idle_secs: 900,
        aliases: &["byebut-media-sidecar", "media", "8083"],
    },
    ServiceSpec {
        canonical: "rust-prediction-sidecar",
        pm2_app: "byebut-prediction-sidecar",
        port: 8087,
        health_path: "/health",
        dormible: true,
        idle_secs: 900,
        aliases: &["byebut-prediction-sidecar", "prediction", "8087"],
    },
    ServiceSpec {
        canonical: "rust-game-dev-sidecar",
        pm2_app: "byebut-game-dev-sidecar",
        port: 8090,
        health_path: "/health",
        dormible: true,
        idle_secs: 900,
        aliases: &["byebut-game-dev-sidecar", "game-dev", "game_dev", "8090"],
    },
    ServiceSpec {
        canonical: "rust-sidecar-core",
        pm2_app: "byebut-sidecar-core",
        port: 8091,
        health_path: "/health",
        dormible: true,
        idle_secs: 900,
        aliases: &["byebut-sidecar-core", "sidecar-core", "core", "8091"],
    },
    ServiceSpec {
        canonical: "rust-llm-sidecar",
        pm2_app: "byebut-llm-sidecar",
        port: 8092,
        health_path: "/health",
        dormible: true,
        idle_secs: 900,
        aliases: &["byebut-llm-sidecar", "llm", "llm-sidecar", "8092", "ollama-proxy"],
    },
    ServiceSpec {
        canonical: "rust-dev-core-gateway",
        pm2_app: "byebut-dev-gateway",
        port: 4040,
        health_path: "/health",
        // NO dormible: la Aduana es el edge filter de TODO el tráfico
        // /api/* (BACKEND_URL/NEXT_PUBLIC_API_URL → :4040). Si duerme,
        // se cae la API entera.
        dormible: false,
        idle_secs: 900,
        aliases: &["byebut-dev-gateway", "dev-gateway", "gateway", "4040"],
    },
];

fn spec_for(name: &str) -> Option<&'static ServiceSpec> {
    let n = name.trim().to_lowercase();
    SERVICES.iter().find(|s| {
        s.canonical.eq_ignore_ascii_case(&n)
            || s.pm2_app.eq_ignore_ascii_case(&n)
            || s.aliases.iter().any(|a| a.eq_ignore_ascii_case(&n))
    })
}

// ─── Estado ────────────────────────────────────────────────────────────

#[derive(Debug)]
struct ServiceRuntime {
    state: PowerState,
    /// Última actividad observada (touch/ensure/boot).
    last_used: Instant,
    /// Última transición de estado (para min_uptime anti-flap).
    state_since: Instant,
    /// Veces que fue despertado por el governor (métrica honesta).
    wake_count: u64,
    /// Veces que fue dormido por el governor.
    sleep_count: u64,
    /// Suma de segundos idle acumulados al momento de cada sleep —
    /// base de `idle_seconds_saved` (estimación de CPU liberada, no
    /// kWh: el TDP no se mide acá).
    idle_secs_at_sleep_sum: u64,
    /// Hora predicha para la que un pre-warm terminó con health confirmado.
    prewarmed_target_hour: Option<i64>,
    /// Hora predicha para la que ya se intentó pre-warm.
    attempted_prewarm_target_hour: Option<i64>,
    /// Hora predicha cuya oportunidad ya se informó en modo monitor.
    reported_prewarm_target_hour: Option<i64>,
}

#[derive(Default)]
pub struct PowerGovernor {
    services: HashMap<String, ServiceRuntime>,
}

fn governor() -> &'static Mutex<PowerGovernor> {
    static G: OnceLock<Mutex<PowerGovernor>> = OnceLock::new();
    G.get_or_init(|| {
        let mut g = PowerGovernor::default();
        for s in SERVICES {
            g.services.insert(
                s.canonical.to_string(),
                ServiceRuntime {
                    state: PowerState::Active,
                    last_used: Instant::now(),
                    state_since: Instant::now(),
                    wake_count: 0,
                    sleep_count: 0,
                    idle_secs_at_sleep_sum: 0,
                    prewarmed_target_hour: None,
                    attempted_prewarm_target_hour: None,
                    reported_prewarm_target_hour: None,
                },
            );
        }
        Mutex::new(g)
    })
}

// ─── Config ────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PowerMode {
    Off,
    Monitor,
    On,
}

fn mode() -> PowerMode {
    match std::env::var("BYEBUT_POWER_MODE")
        .unwrap_or_else(|_| "monitor".to_string())
        .trim()
        .to_lowercase()
        .as_str()
    {
        "off" | "0" | "false" | "no" => PowerMode::Off,
        "on" | "1" | "true" | "yes" => PowerMode::On,
        _ => PowerMode::Monitor,
    }
}

fn eval_secs() -> u64 {
    std::env::var("BYEBUT_POWER_EVAL_SECS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(30)
}

fn min_uptime_secs() -> u64 {
    std::env::var("BYEBUT_POWER_MIN_UPTIME_SECS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(60)
}

fn wake_timeout_secs() -> u64 {
    std::env::var("BYEBUT_POWER_WAKE_TIMEOUT_SECS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(30)
}

fn standby_secs() -> u64 {
    std::env::var("BYEBUT_POWER_STANDBY_SECS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(300)
}

// ─── Presión del host ──────────────────────────────────────────────────
//
// El TTL idle es ciego a la salud del host: un servicio puede estar
// "activo" hace 30s y aun así dormir es lo correcto si el host está al
// 95% de RAM. La presión cierra ese loop: si el host sufre presión
// sostenida, los dormibles menos usados recientemente se duermen aunque
// no hayan llegado a su TTL (wake-on-demand los repone si hace falta).
//
// Env:
// - `BYEBUT_POWER_PRESSURE`              on|off (default on — en monitor
//   solo loguea `would_pressure_sleep`; en on actúa solo el slot activo)
// - `BYEBUT_POWER_PRESSURE_RAM_PCT`      umbral de RAM% (default 85)
// - `BYEBUT_POWER_PRESSURE_CPU_PCT`      umbral de CPU% (default 95)
// - `BYEBUT_POWER_PRESSURE_SUSTAIN`      ticks consecutivos bajo presión
//   antes de actuar — histéresis anti-flap (default 2 ≈ 60s a eval 30s)
// - `BYEBUT_POWER_PRESSURE_MAX_SLEEP`    máx. servicios a dormir por
//   evento de presión (default 2 — anti estampida de wakes)
// - `BYEBUT_POWER_PRESSURE_MIN_IDLE_SECS` idle mínimo para ser candidato
//   por presión (default 120 — por debajo es demanda probable)

static PRESSURE_RAM_PCT: AtomicU32 = AtomicU32::new(0);
static PRESSURE_CPU_PCT: AtomicU32 = AtomicU32::new(0);
static PRESSURE_STREAK: AtomicU32 = AtomicU32::new(0);
static PRESSURE_UPDATED_EPOCH: AtomicU64 = AtomicU64::new(0);

fn pressure_enabled() -> bool {
    !matches!(
        std::env::var("BYEBUT_POWER_PRESSURE")
            .unwrap_or_default()
            .trim()
            .to_lowercase()
            .as_str(),
        "0" | "off" | "false" | "no"
    )
}

fn pressure_ram_pct() -> u32 {
    std::env::var("BYEBUT_POWER_PRESSURE_RAM_PCT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(85)
}

fn pressure_cpu_pct() -> u32 {
    std::env::var("BYEBUT_POWER_PRESSURE_CPU_PCT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(95)
}

fn pressure_sustain_ticks() -> u32 {
    std::env::var("BYEBUT_POWER_PRESSURE_SUSTAIN")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(2)
}

fn pressure_max_sleep() -> usize {
    std::env::var("BYEBUT_POWER_PRESSURE_MAX_SLEEP")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(2)
}

fn pressure_min_idle_secs() -> u64 {
    std::env::var("BYEBUT_POWER_PRESSURE_MIN_IDLE_SECS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(120)
}

/// Samplea RAM%/CPU% del host. El `System` es persistente para que
/// `global_cpu_usage` mida contra el refresh anterior (~un eval tick).
fn host_pressure_sample() -> (u32, u32) {
    static SYS: OnceLock<Mutex<sysinfo::System>> = OnceLock::new();
    let sys = SYS.get_or_init(|| {
        let mut s = sysinfo::System::new();
        s.refresh_cpu_usage();
        s.refresh_memory();
        Mutex::new(s)
    });
    let mut sys = sys.lock().unwrap_or_else(|e| e.into_inner());
    sys.refresh_cpu_usage();
    sys.refresh_memory();
    let total = sys.total_memory();
    let ram_pct = if total > 0 {
        ((sys.used_memory() as u128 * 100) / total as u128).min(100) as u32
    } else {
        0
    };
    // sysinfo 0.30 no expone global_cpu_usage — se promedia por núcleo.
    let cpu_pct = if sys.cpus().is_empty() {
        0
    } else {
        (sys.cpus().iter().map(|c| c.cpu_usage()).sum::<f32>() / sys.cpus().len() as f32)
            .round()
            .clamp(0.0, 100.0) as u32
    };
    (ram_pct, cpu_pct)
}

/// ¿Este proceso es el slot activo del blue-green? El standby corre el
/// mismo binario y su `last_used` está stale (ensure va al activo
/// primero) — si actuara por presión dormiría servicios en uso real.
/// Se lee `.local-runtime/subagent-active.json` en cada eval (~30s,
/// costo trivial) así el gate sigue al flip automático del rebuild.
/// Fail-open: si el archivo falta o no parsea, se asume activo (dev
/// single-slot o runtime sin blue-green).
fn is_active_slot() -> bool {
    let root = match Path::new(env!("CARGO_MANIFEST_DIR")).parent() {
        Some(p) => p.to_path_buf(),
        None => return true,
    };
    let path = root.join(".local-runtime").join("subagent-active.json");
    let Ok(raw) = fs::read_to_string(&path) else {
        return true;
    };
    let Ok(v) = serde_json::from_str::<Value>(&raw) else {
        return true;
    };
    let Some(url) = v
        .pointer("/active/rust-autonomous-sidecar")
        .and_then(|u| u.as_str())
    else {
        return true;
    };
    let active_port = url.rsplit(':').next().and_then(|p| p.parse::<u16>().ok());
    let own_port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8084);
    match active_port {
        Some(p) => p == own_port,
        None => true,
    }
}

/// TTL idle efectivo: env global `BYEBUT_POWER_IDLE_SECS` pisa todo;
/// `BYEBUT_POWER_IDLE_<CANONICAL>_SECS` (mayúsculas, guiones→_) pisa uno.
fn idle_secs_for(spec: &ServiceSpec) -> u64 {
    if let Ok(v) = std::env::var(format!(
        "BYEBUT_POWER_IDLE_{}_SECS",
        spec.canonical.to_uppercase().replace('-', "_")
    )) {
        if let Ok(secs) = v.trim().parse::<u64>() {
            return secs;
        }
    }
    std::env::var("BYEBUT_POWER_IDLE_SECS")
        .ok()
        .and_then(|v| v.trim().parse::<u64>().ok())
        .unwrap_or(spec.idle_secs)
}

// ─── Métricas ──────────────────────────────────────────────────────────

static WAKE_COUNT: AtomicU64 = AtomicU64::new(0);
static SLEEP_COUNT: AtomicU64 = AtomicU64::new(0);
static IDLE_SECONDS_SAVED: AtomicU64 = AtomicU64::new(0);

const USAGE_SAMPLE_RETENTION_DAYS: i64 = 30;
const MAX_USAGE_SAMPLES: usize = 20_000;
const PREWARM_LEAD_MINUTES: i64 = 15;
const PREWARM_MIN_ACTIVE_DAYS: usize = 3;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct UsageSample {
    service: String,
    recorded_at: String,
    local_date: String,
    local_hour: u32,
}

#[derive(Default)]
struct UsageHistory {
    samples: Vec<UsageSample>,
    last_recorded_slot: HashMap<String, i64>,
}

impl UsageHistory {
    fn load() -> Self {
        let path = usage_log_path();
        let contents = match fs::read_to_string(&path) {
            Ok(contents) => contents,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Self::default(),
            Err(error) => {
                tracing::warn!(path = %path.display(), error = %error, "[power] no se pudo leer historial de uso");
                return Self::default();
            }
        };
        let cutoff = Local::now() - chrono::Duration::days(USAGE_SAMPLE_RETENTION_DAYS);
        let mut history = Self::default();
        let mut malformed = 0usize;
        for line in contents.lines() {
            let Ok(sample) = serde_json::from_str::<UsageSample>(line) else {
                malformed += 1;
                continue;
            };
            let Ok(recorded_at) = DateTime::parse_from_rfc3339(&sample.recorded_at) else {
                malformed += 1;
                continue;
            };
            if recorded_at < cutoff {
                continue;
            }
            let slot = recorded_at.timestamp().div_euclid(900);
            history.last_recorded_slot
                .entry(sample.service.clone())
                .and_modify(|last| *last = (*last).max(slot))
                .or_insert(slot);
            history.samples.push(sample);
        }
        if malformed > 0 {
            tracing::warn!(path = %path.display(), malformed, "[power] muestras de uso inválidas ignoradas");
        }
        if history.samples.len() > MAX_USAGE_SAMPLES {
            let excess = history.samples.len() - MAX_USAGE_SAMPLES;
            history.samples.drain(..excess);
        }
        history
    }

    fn record(&mut self, service: &str, now: DateTime<Local>) -> Result<(), String> {
        let slot = now.timestamp().div_euclid(900);
        if self.last_recorded_slot.get(service) == Some(&slot) {
            return Ok(());
        }
        let sample = UsageSample {
            service: service.to_string(),
            recorded_at: now.to_rfc3339(),
            local_date: now.format("%Y-%m-%d").to_string(),
            local_hour: now.hour(),
        };
        self.samples.push(sample.clone());
        if self.samples.len() > MAX_USAGE_SAMPLES {
            let excess = self.samples.len() - MAX_USAGE_SAMPLES;
            self.samples.drain(..excess);
        }

        let path = usage_log_path();
        let parent = path
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."));
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        let line = serde_json::to_string(&sample).map_err(|error| error.to_string())? + "\n";
        let result = if self.samples.len() == MAX_USAGE_SAMPLES {
            let serialized = self.samples.iter()
                .map(serde_json::to_string)
                .collect::<Result<Vec<_>, _>>()
                .map_err(|error| error.to_string())?
                .join("\n");
            fs::write(&path, format!("{serialized}\n")).map_err(|error| error.to_string())
        } else {
            OpenOptions::new()
                .create(true)
                .append(true)
                .open(&path)
                .and_then(|mut file| file.write_all(line.as_bytes()))
                .map_err(|error| error.to_string())
        };
        if result.is_ok() {
            self.last_recorded_slot.insert(service.to_string(), slot);
        }
        result
    }
}

fn usage_log_path() -> PathBuf {
    std::env::var_os("BYEBUT_POWER_USAGE_LOG")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(".local-runtime").join("power-usage.jsonl"))
}

fn usage_history() -> &'static Mutex<UsageHistory> {
    static HISTORY: OnceLock<Mutex<UsageHistory>> = OnceLock::new();
    HISTORY.get_or_init(|| Mutex::new(UsageHistory::load()))
}

fn record_usage(spec: &'static ServiceSpec) {
    let result = usage_history()
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .record(spec.canonical, Local::now());
    if let Err(error) = result {
        tracing::warn!(service = spec.canonical, error = %error, "[power] no se pudo persistir muestra de uso");
    }
}

fn recurring_usage_days(
    samples: &[UsageSample],
    service: &str,
    target_hour: u32,
    now: DateTime<Local>,
) -> usize {
    let cutoff = now.date_naive() - chrono::Duration::days(14);
    let today = now.date_naive();
    let mut active_days = HashSet::new();
    for sample in samples.iter().filter(|sample| {
        sample.service == service && sample.local_hour == target_hour
    }) {
        let Ok(date) = chrono::NaiveDate::parse_from_str(&sample.local_date, "%Y-%m-%d") else {
            continue;
        };
        if date >= cutoff && date <= today {
            active_days.insert(date.format("%Y-%m-%d").to_string());
        }
    }
    active_days.len()
}

fn predicted_prewarm_target(now: DateTime<Local>) -> Option<(u32, i64)> {
    if now.minute() < 60 - PREWARM_LEAD_MINUTES as u32 {
        return None;
    }
    let target = now + chrono::Duration::minutes(PREWARM_LEAD_MINUTES);
    Some((target.hour(), target.timestamp().div_euclid(3600)))
}

fn predicted_prewarm_services(now: DateTime<Local>) -> Vec<(&'static ServiceSpec, i64, usize)> {
    let Some((target_hour, target_epoch_hour)) = predicted_prewarm_target(now) else {
        return Vec::new();
    };
    let history = usage_history().lock().unwrap_or_else(|error| error.into_inner());
    SERVICES.iter()
        .filter(|spec| spec.dormible)
        .filter_map(|spec| {
            let active_days =
                recurring_usage_days(&history.samples, spec.canonical, target_hour, now);
            (active_days >= PREWARM_MIN_ACTIVE_DAYS)
                .then_some((spec, target_epoch_hour, active_days))
        })
        .collect()
}
// ─── API pública ───────────────────────────────────────────────────────

/// Registra actividad sobre un servicio (proxy Express, delegación de
/// agente, probe manual). Barato: un lock + write. Si el servicio estaba
/// `asleep`, el tráfico que llega sin `ensure` previo queda logueado —
/// es señal de un camino de wake-on-demand faltante.
pub fn touch(name: &str) -> bool {
    let Some(spec) = spec_for(name) else {
        return false;
    };
    let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
    if let Some(rt) = g.services.get_mut(spec.canonical) {
        let was = rt.state;
        rt.last_used = Instant::now();
        if was == PowerState::Asleep {
            tracing::warn!(
                service = spec.canonical,
                "[power] touch sobre servicio ASLEEP — falta wake-on-demand en este camino"
            );
        } else if was == PowerState::Standby {
            rt.state = PowerState::Active;
        }
        true
    } else {
        false
    }
}

/// Estado actual conocido por el governor (sin probe de red).
pub fn state_of(name: &str) -> Option<PowerState> {
    let spec = spec_for(name)?;
    let g = governor().lock().unwrap_or_else(|e| e.into_inner());
    g.services.get(spec.canonical).map(|rt| rt.state)
}

/// true si el servicio está dormido — lo usan uptime/smoke/maintenance
/// para reportar `asleep` en vez de `down`.
pub fn is_asleep(name: &str) -> bool {
    state_of(name) == Some(PowerState::Asleep)
}

/// Extrae el puerto de `http://host:port/path` (los sidecars siempre son
/// 127.0.0.1; IPv6/userinfo no aplican en este stack).
fn url_port(url: &str) -> Option<u16> {
    let rest = url.split("://").nth(1)?;
    let authority = rest.split(['/', '?', '#']).next()?;
    let port_str = authority.rsplit(':').next()?;
    if port_str.len() == authority.len() {
        return None; // sin ':' → sin puerto explícito
    }
    port_str.parse().ok()
}

/// Supresión de demanda para trabajo interno de fondo (smoke scheduler,
/// post-wake smoke). Mientras el guard vive, `ensure_url` —la vía que
/// usan los delegates internos— reporta el estado sin despertar, sin
/// tocar `last_used` y sin registrar uso: un probe no es demanda.
/// `ensure`/`ensure_observe` directos (endpoint HTTP, callers que
/// declaran su intención) NO se ven afectados.
static DEMAND_SUPPRESSED: AtomicUsize = AtomicUsize::new(0);

pub struct DemandSuppression;

impl Drop for DemandSuppression {
    fn drop(&mut self) {
        DEMAND_SUPPRESSED.fetch_sub(1, Ordering::SeqCst);
    }
}

/// Entra en modo supresión; el guard RAII restaura al salir de scope.
/// Anidable (smoke dentro de smoke no rompe el conteo).
pub fn suppress_demand() -> DemandSuppression {
    DEMAND_SUPPRESSED.fetch_add(1, Ordering::SeqCst);
    DemandSuppression
}

fn demand_suppressed() -> bool {
    DEMAND_SUPPRESSED.load(Ordering::SeqCst) > 0
}

/// ensure por URL — punto único de wake-on-demand para agentes
/// delegates_http: `power::ensure_url(&base).await` antes del request.
/// Idempotente y ~1ms en caliente. En monitor/off reporta honestamente
/// sin despertar (y nada duerme realmente en esos modos). Bajo
/// `suppress_demand()` (smoke y sondas de fondo) se degrada a observe:
/// el request igual sale, pero no cuenta como uso ni despierta nada.
pub async fn ensure_url(url: &str) {
    if let Some(port) = url_port(url) {
        if demand_suppressed() {
            let _ = ensure_observe(&port.to_string()).await;
        } else {
            let _ = ensure(&port.to_string()).await;
        }
    }
}

/// touch por URL — para tráfico observado que no debe despertar
/// (p.ej. el propio health poll del governor, sondas).
pub fn touch_url(url: &str) -> bool {
    url_port(url).map(|p| touch(&p.to_string())).unwrap_or(false)
}

/// GET /api/v1/power/status — tabla completa. `?probe=1` agrega un health
/// check real por servicio (más lento, la fuente de verdad en vivo).
pub async fn status_json(probe: bool) -> Value {
    let mode = mode();
    // Fase 1 (sync, bajo lock): snapshot del estado conocido. El guard
    // NO puede cruzar un .await — MutexGuard no es Send y rompe el
    // future para actix/tokio::spawn. Los probes van en fase 2.
    let (rows, probe_targets): (Vec<Value>, Vec<(usize, u16, &'static str, bool, bool)>) = {
        let g = governor().lock().unwrap_or_else(|e| e.into_inner());
        let now = Instant::now();
        let mut rows = Vec::new();
        let mut targets = Vec::new();
        for spec in SERVICES {
            let rt = g.services.get(spec.canonical);
            let (state, last_used_secs, state_for_secs, wake_count, sleep_count) = rt
                .map(|r| {
                    (
                        r.state,
                        now.duration_since(r.last_used).as_secs(),
                        now.duration_since(r.state_since).as_secs(),
                        r.wake_count,
                        r.sleep_count,
                    )
                })
                .unwrap_or((PowerState::Active, 0, 0, 0, 0));

            let row = json!({
                "service": spec.canonical,
                "pm2_app": spec.pm2_app,
                "port": spec.port,
                "state": state.as_str(),
                "dormible": spec.dormible,
                "idle_secs": if spec.dormible {
                    json!(idle_secs_for(spec))
                } else {
                    Value::Null
                },
                "idle_for_secs": last_used_secs,
                "state_for_secs": state_for_secs,
                "wake_count": wake_count,
                "sleep_count": sleep_count,
            });
            if probe {
                // (row_idx, port, health_path, era_asleep, era_dormible_no_asleep)
                targets.push((
                    rows.len(),
                    spec.port,
                    spec.health_path,
                    state == PowerState::Asleep,
                    state != PowerState::Asleep && spec.dormible,
                ));
            }
            rows.push(row);
        }
        (rows, targets)
    }; // guard liberado acá

    // Fase 2: probes de red en paralelo acotado (por si ?probe=1 se usa
    // seguido — 11 servicios × timeout corto igual es un stall).
    let mut rows = rows;
    if probe && !probe_targets.is_empty() {
        let mut set = tokio::task::JoinSet::new();
        for (idx, port, health_path, was_asleep, was_dormible_active) in probe_targets {
            set.spawn(async move {
                let healthy = probe_health(port, health_path).await;
                (idx, healthy, was_asleep, was_dormible_active)
            });
        }
        while let Some(Ok((idx, healthy, was_asleep, was_dormible_active))) = set.join_next().await {
            let row = &mut rows[idx];
            row["healthy"] = json!(healthy);
            if was_asleep && healthy {
                row["state"] = json!("active");
                row["note"] = json!("probe: asleep but healthy — posible wake externo");
            } else if was_dormible_active && !healthy {
                row["note"] = json!("probe: no responde /health");
            }
        }
    }

    json!({
        "mode": match mode { PowerMode::Off => "off", PowerMode::Monitor => "monitor", PowerMode::On => "on" },
        "eval_secs": eval_secs(),
        "min_uptime_secs": min_uptime_secs(),
        "wake_timeout_secs": wake_timeout_secs(),
        "pressure": {
            "enabled": pressure_enabled(),
            "ram_pct": PRESSURE_RAM_PCT.load(Ordering::Relaxed),
            "cpu_pct": PRESSURE_CPU_PCT.load(Ordering::Relaxed),
            "ram_threshold": pressure_ram_pct(),
            "cpu_threshold": pressure_cpu_pct(),
            "sustain_ticks": pressure_sustain_ticks(),
            "streak": PRESSURE_STREAK.load(Ordering::Relaxed),
            "sustained": PRESSURE_STREAK.load(Ordering::Relaxed) >= pressure_sustain_ticks(),
            "max_sleep": pressure_max_sleep(),
            "min_idle_secs": pressure_min_idle_secs(),
            "active_slot": is_active_slot(),
            "updated_epoch": PRESSURE_UPDATED_EPOCH.load(Ordering::Relaxed),
        },
        "services": rows,
        "totals": {
            "wake_count": WAKE_COUNT.load(Ordering::Relaxed),
            "sleep_count": SLEEP_COUNT.load(Ordering::Relaxed),
            "idle_seconds_saved": IDLE_SECONDS_SAVED.load(Ordering::Relaxed),
        },
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}

/// ensure(service) — puerta del wake-on-demand. Idempotente:
/// - active/standby → touch + ~1ms.
/// - asleep + mode on → wake real (pm2 start + health poll).
/// - asleep + mode monitor/off → reporta `would_wake`/`asleep` honesto.
/// - waking → espera el resultado del wake en curso (o timeout corto).
pub async fn ensure(name: &str) -> Value {
    let Some(spec) = spec_for(name) else {
        return json!({ "ok": false, "error": "unknown_service", "service": name });
    };

    // Estado primero: touch sobre Asleep loguearía warn de "camino
    // faltante" y ensure ES el camino — se toca solo si no está asleep.
    let (state, m) = {
        let g = governor().lock().unwrap_or_else(|e| e.into_inner());
        let rt = g.services.get(spec.canonical);
        (
            rt.map(|r| r.state).unwrap_or(PowerState::Active),
            mode(),
        )
    };

    match state {
        PowerState::Active | PowerState::Standby => {
            touch(spec.canonical);
            record_usage(spec);
            json!({ "ok": true, "service": spec.canonical, "state": "active", "woke": false })
        }
        PowerState::Waking => {
            // Otro ensure ya está despertando — esperar su resultado.
            let deadline = Instant::now() + Duration::from_secs(wake_timeout_secs());
            loop {
                tokio::time::sleep(Duration::from_millis(200)).await;
                let s = state_of(spec.canonical).unwrap_or(PowerState::Active);
                if s != PowerState::Waking || Instant::now() > deadline {
                    let result = json!({
                        "ok": s != PowerState::Asleep,
                        "service": spec.canonical,
                        "state": s.as_str(),
                        "woke": true,
                    });
                    if result["ok"].as_bool() == Some(true) {
                        record_usage(spec);
                    }
                    return result;
                }
            }
        }
        PowerState::Asleep => match m {
            PowerMode::On => {
                let result = wake(spec).await;
                if result["ok"].as_bool() == Some(true) {
                    record_usage(spec);
                }
                result
            }
            PowerMode::Monitor => {
                publish_power_event("power.ensure_blocked", spec, json!({
                    "reason": "mode=monitor — ensure no despierta en monitor",
                }));
                json!({
                    "ok": false,
                    "service": spec.canonical,
                    "state": "asleep",
                    "mode": "monitor",
                    "would_wake": true,
                    "error": "service_asleep_monitor_mode",
                })
            }
            PowerMode::Off => json!({
                "ok": false,
                "service": spec.canonical,
                "state": "asleep",
                "mode": "off",
                "error": "service_asleep_power_off",
            }),
        },
    }
}

/// ensure con `observe`: reporta el estado SIN tocar `last_used`, SIN
/// despertar y SIN registrar uso. Es la respuesta correcta para sondas
/// y loops de fondo — un probe no es demanda (misma regla que el
/// `skipped_asleep` del smoke scheduler). Si el servicio está asleep,
/// observe NO lo despierta: el caller decide si su trabajo justifica
/// un `ensure` real.
pub async fn ensure_observe(name: &str) -> Value {
    let Some(spec) = spec_for(name) else {
        return json!({ "ok": false, "error": "unknown_service", "service": name });
    };
    let state = state_of(spec.canonical).unwrap_or(PowerState::Active);
    json!({
        "ok": true,
        "service": spec.canonical,
        "state": state.as_str(),
        "asleep": state == PowerState::Asleep,
        "observed": true,
        "woke": false,
    })
}

/// Sleep manual de un servicio (el endpoint lo pasa por repair_policy).
/// Solo tiene efecto en mode=on; en monitor loguea la decisión.
pub async fn sleep_now(name: &str, reason: &str) -> Value {
    let Some(spec) = spec_for(name) else {
        return json!({ "ok": false, "error": "unknown_service", "service": name });
    };
    if !spec.dormible {
        return json!({
            "ok": false,
            "service": spec.canonical,
            "error": "never_sleep_service",
        });
    }
    match mode() {
        PowerMode::On => do_sleep(spec, reason).await,
        PowerMode::Monitor => {
            tracing::info!(
                service = spec.canonical,
                "[power] monitor: habría dormido {} ({})",
                spec.canonical,
                reason
            );
            json!({
                "ok": true,
                "service": spec.canonical,
                "mode": "monitor",
                "would_sleep": true,
                "reason": reason,
            })
        }
        PowerMode::Off => json!({
            "ok": false,
            "service": spec.canonical,
            "mode": "off",
            "error": "power_mode_off",
        }),
    }
}

// ─── Scheduler ─────────────────────────────────────────────────────────

/// Loop de evaluación: cada `BYEBUT_POWER_EVAL_SECS` revisa idles.
/// En monitor solo loguea; en on ejecuta sleep. Barato: un lock +
/// comparaciones por tick — no hay probes de red en el loop.
pub fn spawn_governor() {
    let secs = eval_secs();
    if secs == 0 {
        tracing::info!("power governor: desactivado (BYEBUT_POWER_EVAL_SECS=0)");
        return;
    }
    tracing::info!(
        "power governor: modo={:?} eval cada {}s",
        mode(),
        secs
    );
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(90)).await; // warmup post-boot
        let mut interval = tokio::time::interval(Duration::from_secs(secs));
        interval.tick().await;
        loop {
            interval.tick().await;
            reconcile_with_pm2().await;
            eval_once().await;
        }
    });
}

/// Estado real de pm2 por app (`pm2 jlist`, una vez por eval).
/// PM2 es la única fuente de lifecycle — si el governor cree que un
/// servicio está `active` pero pm2 lo tiene `stopped` (stop manual,
/// `pm2 save`/resurrect parcial, o el governor reiniciado después del
/// stop), hay que reconciliar: si no, el sistema reporta "down"
/// servicios que duermen a propósito y `ensure` nunca vuelve a dormir
/// lo que ya está stopped (estado zombie: ni asleep ni realmente up).
/// Devuelve mapa vacío si pm2 no responde — no reconciliar a ciegas.
async fn pm2_statuses() -> HashMap<String, String> {
    let output = if cfg!(windows) {
        let mut cmd = crate::hidden_command::hidden_tokio_command("cmd");
        cmd.arg("/c").arg("pm2").arg("jlist");
        cmd.output().await
    } else {
        let mut cmd = crate::hidden_command::hidden_tokio_command("pm2");
        cmd.arg("jlist");
        cmd.output().await
    };
    let Ok(output) = output else {
        return HashMap::new();
    };
    if !output.status.success() {
        return HashMap::new();
    }
    let Ok(list) = serde_json::from_slice::<Vec<Value>>(&output.stdout) else {
        tracing::warn!("[power] pm2 jlist: JSON inválido — reconcile skip");
        return HashMap::new();
    };
    let mut map = HashMap::with_capacity(list.len());
    for proc in &list {
        let name = proc
            .pointer("/pm2_env/name")
            .or_else(|| proc.get("name"))
            .and_then(|v| v.as_str());
        let status = proc
            .pointer("/pm2_env/status")
            .and_then(|v| v.as_str());
        if let (Some(n), Some(s)) = (name, status) {
            map.insert(n.to_string(), s.to_string());
        }
    }
    map
}

/// Reconcilia el estado conocido del governor con la realidad de pm2.
/// Solo aplica a servicios dormibles (los never_sleep no tienen ciclo
/// de vida gobernado) y nunca toca `Waking` (hay un wake en curso).
async fn reconcile_with_pm2() {
    let statuses = pm2_statuses().await;
    if statuses.is_empty() {
        return;
    }
    let now = Instant::now();
    let mut corrections: Vec<(&'static ServiceSpec, PowerState, &str)> = Vec::new();
    {
        let g = governor().lock().unwrap_or_else(|e| e.into_inner());
        for spec in SERVICES.iter().filter(|s| s.dormible) {
            let Some(rt) = g.services.get(spec.canonical) else {
                continue;
            };
            if rt.state == PowerState::Waking {
                continue;
            }
            let Some(pm2_status) = statuses.get(spec.pm2_app).map(|s| s.as_str()) else {
                continue;
            };
            match (rt.state, pm2_status) {
                // pm2 stopped pero el governor creía activo/standby →
                // slept por fuera (o el governor se reinició post-stop).
                (PowerState::Active | PowerState::Standby, "stopped") => {
                    corrections.push((spec, PowerState::Asleep, "pm2_stopped"));
                }
                // pm2 online pero el governor creía asleep → despertado
                // por fuera del governor (pm2 resurrect, start manual).
                (PowerState::Asleep, "online") => {
                    corrections.push((spec, PowerState::Active, "pm2_online"));
                }
                _ => {}
            }
        }
    }
    if corrections.is_empty() {
        return;
    }
    let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
    for (spec, new_state, reason) in corrections {
        if let Some(rt) = g.services.get_mut(spec.canonical) {
            let old = rt.state;
            rt.state = new_state;
            rt.state_since = now;
            if new_state == PowerState::Active {
                rt.last_used = now;
            }
            drop(g);
            publish_power_event(
                "power.reconcile",
                spec,
                json!({
                    "from": old.as_str(),
                    "to": new_state.as_str(),
                    "reason": reason,
                }),
            );
            tracing::info!(
                service = spec.canonical,
                from = old.as_str(),
                to = new_state.as_str(),
                reason,
                "[power] reconcile con pm2"
            );
            g = governor().lock().unwrap_or_else(|e| e.into_inner());
        }
    }
}

/// Reaper de `Waking` trabados: si un wake terminó con health_timeout,
/// el estado queda `Waking` para que el próximo ensure reintente — pero
/// nadie re-polea por sí solo, y un boot lento (p.ej. sidecar Python)
/// puede tardar más que `wake_timeout`. Pasado el timeout + margen, se
/// re-sondea /health una vez por eval:
/// - healthy → `Active` (el wake había funcionado, solo tarde).
/// - unhealthy → `Asleep`: reconcile_with_pm2 lo promueve a `Active` si
///   pm2 lo tiene online (servicio vivo pero /health roto) o lo deja
///   dormido si pm2 está stopped (próximo ensure = boot fresco).
async fn reap_stuck_waking() {
    let stuck_after = wake_timeout_secs() + 30;
    let candidates: Vec<&'static ServiceSpec> = {
        let g = governor().lock().unwrap_or_else(|e| e.into_inner());
        let now = Instant::now();
        SERVICES
            .iter()
            .filter(|s| s.dormible)
            .filter(|s| {
                g.services.get(s.canonical).is_some_and(|rt| {
                    rt.state == PowerState::Waking
                        && now.duration_since(rt.state_since).as_secs() > stuck_after
                })
            })
            .collect()
    };
    for spec in candidates {
        let healthy = probe_health(spec.port, spec.health_path).await;
        let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
        if let Some(rt) = g.services.get_mut(spec.canonical) {
            // Solo transiciona si sigue Waking — un ensure concurrente
            // pudo haberlo movido ya.
            if rt.state != PowerState::Waking {
                continue;
            }
            rt.state = if healthy {
                rt.last_used = Instant::now();
                rt.wake_count += 1;
                PowerState::Active
            } else {
                PowerState::Asleep
            };
            rt.state_since = Instant::now();
            tracing::info!(
                service = spec.canonical,
                healthy,
                "[power] reap waking trabado"
            );
        }
    }
}

async fn eval_once() {
    let m = mode();
    if m == PowerMode::Off {
        return;
    }
    // Solo el slot activo del blue-green actúa. El standby corre el
    // mismo binario pero su `last_used` está stale (ensure va al activo
    // primero): en modo `on` dormiría/despertaría servicios en uso real
    // y duplicaría el trabajo de fondo del activo. Como monitor efectivo
    // sigue reconciliando estado y logueando lo que haría.
    let m = if m == PowerMode::On && !is_active_slot() {
        PowerMode::Monitor
    } else {
        m
    };
    prewarm_predicted(m).await;
    reap_stuck_waking().await;
    let now = Instant::now();
    let current_epoch_hour = Local::now().timestamp().div_euclid(3600);
    // Snapshot de candidatos (specs dormibles con idle excedido) y de
    // transiciones a standby — una sola pasada de lectura, sin mutar
    // bajo el lock (después se aplica en segunda pasada).
    let mut sleep_candidates: Vec<(&'static ServiceSpec, u64)> = Vec::new();
    let mut standby_candidates: Vec<&'static ServiceSpec> = Vec::new();
    {
        let g = governor().lock().unwrap_or_else(|e| e.into_inner());
        for spec in SERVICES.iter().filter(|s| s.dormible) {
            let Some(rt) = g.services.get(spec.canonical) else {
                continue;
            };
            if rt.state != PowerState::Active && rt.state != PowerState::Standby {
                continue;
            }
            if now.duration_since(rt.state_since).as_secs() < min_uptime_secs() {
                continue;
            }
            let idle = now.duration_since(rt.last_used).as_secs();
            let ttl = idle_secs_for(spec);
            let prewarm_window = rt
                .prewarmed_target_hour
                .is_some_and(|target_hour| target_hour >= current_epoch_hour);
            if idle >= ttl && !prewarm_window {
                sleep_candidates.push((spec, idle));
            } else if m == PowerMode::Monitor
                && idle >= standby_secs()
                && rt.state == PowerState::Active
            {
                standby_candidates.push(spec);
            }
        }
    }

    // Segunda pasada: transiciones active→standby (baratas, solo estado).
    if !standby_candidates.is_empty() {
        let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
        for spec in standby_candidates {
            if let Some(rt) = g.services.get_mut(spec.canonical) {
                if rt.state == PowerState::Active {
                    rt.state = PowerState::Standby;
                    rt.state_since = Instant::now();
                    tracing::debug!(
                        service = spec.canonical,
                        "[power] monitor: {} → standby (idle {}s)",
                        spec.canonical,
                        now.duration_since(rt.last_used).as_secs()
                    );
                }
            }
        }
    }

    for (spec, idle_for) in sleep_candidates {
        match m {
            PowerMode::Monitor => {
                tracing::info!(
                    service = spec.canonical,
                    idle_secs = idle_for,
                    ttl = idle_secs_for(spec),
                    "[power] monitor: habría dormido {} (idle {}s > ttl {}s)",
                    spec.canonical,
                    idle_for,
                    idle_secs_for(spec)
                );
                // Reflejar el estado que tendría en `on` para que status
                // muestre la decisión — pero SIN tocar el proceso.
                let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
                if let Some(rt) = g.services.get_mut(spec.canonical) {
                    if rt.state == PowerState::Active || rt.state == PowerState::Standby {
                        rt.state = PowerState::Standby; // standby = "candidato a dormir"
                        rt.state_since = Instant::now();
                    }
                }
            }
            PowerMode::On => {
                let reason = format!("idle {}s > ttl {}s (auto)", idle_for, idle_secs_for(spec));
                let res = do_sleep(spec, &reason).await;
                if res["ok"].as_bool() == Some(true) {
                    tracing::info!(
                        service = spec.canonical,
                        "[power] sleep OK: {}",
                        spec.canonical
                    );
                } else {
                    tracing::warn!(
                        service = spec.canonical,
                        error = %res["error"].as_str().unwrap_or("?"),
                        "[power] sleep falló: {}",
                        spec.canonical
                    );
                }
            }
            PowerMode::Off => {}
        }
    }

    eval_pressure(m).await;
}

/// Presión del host → sleep preventivo de dormibles idle-no-TTL.
/// Se evalúa en monitor (log `would_pressure_sleep`) y en on (actúa
/// solo el slot activo del blue-green — el standby tiene last_used
/// stale y no debe dormir servicios en uso). La histéresis
/// (`PRESSURE_SUSTAIN` ticks consecutivos) evita flap por picos.
async fn eval_pressure(m: PowerMode) {
    if m == PowerMode::Off || !pressure_enabled() {
        PRESSURE_STREAK.store(0, Ordering::Relaxed);
        return;
    }
    let (ram_pct, cpu_pct) = host_pressure_sample();
    PRESSURE_RAM_PCT.store(ram_pct, Ordering::Relaxed);
    PRESSURE_CPU_PCT.store(cpu_pct, Ordering::Relaxed);
    PRESSURE_UPDATED_EPOCH.store(
        chrono::Utc::now().timestamp().max(0) as u64,
        Ordering::Relaxed,
    );

    let under_pressure = ram_pct >= pressure_ram_pct() || cpu_pct >= pressure_cpu_pct();
    let streak = if under_pressure {
        PRESSURE_STREAK.fetch_add(1, Ordering::Relaxed) + 1
    } else {
        PRESSURE_STREAK.store(0, Ordering::Relaxed);
        0
    };
    if streak < pressure_sustain_ticks() {
        return;
    }

    // Candidatos: dormibles activos/standby, con uptime suficiente, idle
    // >= piso de presión (más laxo que el TTL — ese es el punto) y fuera
    // de ventana de pre-warm. Orden: más idle primero = más barato de
    // perder. Se duerme de a `max_sleep` por evento.
    let now = Instant::now();
    let current_epoch_hour = Local::now().timestamp().div_euclid(3600);
    let mut candidates: Vec<(&'static ServiceSpec, u64)> = Vec::new();
    {
        let g = governor().lock().unwrap_or_else(|e| e.into_inner());
        for spec in SERVICES.iter().filter(|s| s.dormible) {
            let Some(rt) = g.services.get(spec.canonical) else {
                continue;
            };
            if rt.state != PowerState::Active && rt.state != PowerState::Standby {
                continue;
            }
            if now.duration_since(rt.state_since).as_secs() < min_uptime_secs() {
                continue;
            }
            let idle = now.duration_since(rt.last_used).as_secs();
            if idle < pressure_min_idle_secs() {
                continue;
            }
            let prewarm_window = rt
                .prewarmed_target_hour
                .is_some_and(|target_hour| target_hour >= current_epoch_hour);
            if prewarm_window {
                continue;
            }
            candidates.push((spec, idle));
        }
    }
    candidates.sort_by(|a, b| b.1.cmp(&a.1));
    candidates.truncate(pressure_max_sleep());
    if candidates.is_empty() {
        return;
    }

    let active_slot = is_active_slot();
    for (spec, idle_for) in candidates {
        let reason = format!(
            "pressure ram={}% cpu={}% streak={} (idle {}s)",
            ram_pct, cpu_pct, streak, idle_for
        );
        match m {
            PowerMode::Monitor => {
                tracing::info!(
                    service = spec.canonical,
                    ram_pct,
                    cpu_pct,
                    "[power] monitor: pressure_sleep {} — {}",
                    spec.canonical,
                    reason
                );
            }
            PowerMode::On => {
                if !active_slot {
                    tracing::debug!(
                        service = spec.canonical,
                        "[power] standby slot: pressure_sleep skip {} (no es el slot activo)",
                        spec.canonical
                    );
                    continue;
                }
                let res = do_sleep(spec, &reason).await;
                if res["ok"].as_bool() == Some(true) {
                    tracing::info!(
                        service = spec.canonical,
                        "[power] pressure sleep OK: {}",
                        spec.canonical
                    );
                } else {
                    tracing::warn!(
                        service = spec.canonical,
                        error = %res["error"].as_str().unwrap_or("?"),
                        "[power] pressure sleep falló: {}",
                        spec.canonical
                    );
                }
            }
            PowerMode::Off => {}
        }
    }
}

async fn prewarm_predicted(m: PowerMode) {
    let now = Local::now();
    let target_hour = predicted_prewarm_target(now).map(|(hour, _)| hour);
    for (spec, target_epoch_hour, active_days) in predicted_prewarm_services(now) {
        let should_attempt = {
            let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
            let Some(rt) = g.services.get_mut(spec.canonical) else {
                continue;
            };
            if rt.state == PowerState::Waking {
                false
            } else if m == PowerMode::Monitor {
                if rt.reported_prewarm_target_hour == Some(target_epoch_hour) {
                    false
                } else {
                    rt.reported_prewarm_target_hour = Some(target_epoch_hour);
                    true
                }
            } else if rt.attempted_prewarm_target_hour == Some(target_epoch_hour) {
                false
            } else {
                rt.attempted_prewarm_target_hour = Some(target_epoch_hour);
                true
            }
        };
        if !should_attempt {
            continue;
        }

        if m == PowerMode::Monitor {
            tracing::info!(
                service = spec.canonical,
                target_hour = target_hour.unwrap_or(now.hour()),
                active_days,
                "[power] monitor: candidato a pre-warm por uso recurrente"
            );
            publish_power_event(
                "power.prewarm_candidate",
                spec,
                json!({
                    "target_epoch_hour": target_epoch_hour,
                    "target_hour": target_hour,
                    "lead_minutes": PREWARM_LEAD_MINUTES,
                    "active_days": active_days,
                    "minimum_active_days": PREWARM_MIN_ACTIVE_DAYS,
                }),
            );
            continue;
        }

        let started = Instant::now();
        let result = if state_of(spec.canonical) == Some(PowerState::Asleep) {
            wake(spec).await
        } else {
            json!({ "ok": true, "service": spec.canonical, "state": "already_running" })
        };
        let healthy = result["ok"].as_bool() == Some(true)
            && probe_health(spec.port, spec.health_path).await;
        let duration_ms = started.elapsed().as_millis() as u64;
        if healthy {
            if let Some(rt) = governor()
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .services
                .get_mut(spec.canonical)
            {
                rt.prewarmed_target_hour = Some(target_epoch_hour);
            }
        }
        publish_power_event(
            "power.prewarm",
            spec,
            json!({
                "ok": healthy,
                "target_epoch_hour": target_epoch_hour,
                "target_hour": target_hour,
                "lead_minutes": PREWARM_LEAD_MINUTES,
                "active_days": active_days,
                "duration_ms": duration_ms,
                "method": "wake_and_health_probe",
            }),
        );
        if healthy {
            tracing::info!(
                service = spec.canonical,
                duration_ms,
                "[power] pre-warm completado"
            );
        } else {
            tracing::warn!(
                service = spec.canonical,
                result = %result,
                "[power] pre-warm falló o no confirmó health"
            );
        }
    }
}

// ─── Sleep / Wake reales (mode=on) ────────────────────────────────────

/// pm2 stop/start cross-platform: en Windows `pm2` es un shim .cmd que
/// CreateProcess no resuelve sin shell → `cmd /c pm2 ...`.
async fn pm2(args: &[&str]) -> Result<String, String> {
    let output = if cfg!(windows) {
        let mut cmd = crate::hidden_command::hidden_tokio_command("cmd");
        cmd.arg("/c").arg("pm2").args(args);
        cmd.output().await
    } else {
        let mut cmd = crate::hidden_command::hidden_tokio_command("pm2");
        cmd.args(args);
        cmd.output().await
    }
    .map_err(|e| format!("pm2 spawn error: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    if output.status.success() {
        Ok(format!("{}{}", stdout, stderr))
    } else {
        Err(format!(
            "pm2 {} exit {}: {}{}",
            args.join(" "),
            output.status,
            stdout,
            stderr
        ))
    }
}

async fn probe_health(port: u16, path: &str) -> bool {
    let url = format!("http://127.0.0.1:{}{}", port, path);
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_millis(1200))
        .build()
    {
        Ok(c) => c,
        Err(_) => return false,
    };
    matches!(
        client.get(&url).send().await,
        Ok(resp) if resp.status().is_success()
    )
}

async fn do_sleep(spec: &'static ServiceSpec, reason: &str) -> Value {
    // Marcar Asleep optimista y revertir si pm2 falla — el estado
    // refleja la intención real. idle_for = segundos sin actividad al
    // momento del sleep (proxy de CPU liberada, NO kWh medido).
    let idle_for = {
        let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
        if let Some(rt) = g.services.get_mut(spec.canonical) {
            let idle = rt.last_used.elapsed().as_secs();
            rt.state = PowerState::Asleep;
            rt.state_since = Instant::now();
            rt.sleep_count += 1;
            rt.idle_secs_at_sleep_sum += idle;
            idle
        } else {
            0
        }
    };
    match pm2(&["stop", spec.pm2_app]).await {
        Ok(_) => {
            SLEEP_COUNT.fetch_add(1, Ordering::Relaxed);
            IDLE_SECONDS_SAVED.fetch_add(idle_for, Ordering::Relaxed);
            publish_power_event(
                "power.sleep",
                spec,
                json!({ "reason": reason, "pm2_app": spec.pm2_app }),
            );
            tracing::info!(
                service = spec.canonical,
                "[power] {} dormido ({})",
                spec.canonical,
                reason
            );
            json!({
                "ok": true,
                "service": spec.canonical,
                "state": "asleep",
                "reason": reason,
            })
        }
        Err(e) => {
            // Revertir a Active: pm2 stop falló, el proceso sigue vivo.
            let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
            if let Some(rt) = g.services.get_mut(spec.canonical) {
                rt.state = PowerState::Active;
                rt.state_since = Instant::now();
                rt.sleep_count = rt.sleep_count.saturating_sub(1);
            }
            drop(g);
            json!({
                "ok": false,
                "service": spec.canonical,
                "error": "pm2_stop_failed",
                "detail": e,
            })
        }
    }
}

async fn wake(spec: &'static ServiceSpec) -> Value {
    // Guard contra wake duplicado.
    {
        let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
        if let Some(rt) = g.services.get_mut(spec.canonical) {
            if rt.state == PowerState::Waking {
                // Otro wake en curso — ensure() del caller ya espera.
            } else {
                rt.state = PowerState::Waking;
                rt.state_since = Instant::now();
            }
        }
    }
    match pm2(&["start", spec.pm2_app]).await {
        Ok(_) => {
            // Poll /health hasta wake_timeout.
            let deadline = Instant::now() + Duration::from_secs(wake_timeout_secs());
            let mut healthy = false;
            while Instant::now() < deadline {
                if probe_health(spec.port, spec.health_path).await {
                    healthy = true;
                    break;
                }
                tokio::time::sleep(Duration::from_millis(500)).await;
            }
            let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
            if let Some(rt) = g.services.get_mut(spec.canonical) {
                rt.state = if healthy {
                    PowerState::Active
                } else {
                    // pm2 arrancó pero /health no respondió — estado
                    // honesto: sigue waking para que el próximo ensure
                    // reintente el poll en vez de asumir muerto.
                    PowerState::Waking
                };
                rt.state_since = Instant::now();
                rt.last_used = Instant::now();
                if healthy {
                    rt.wake_count += 1;
                }
            }
            drop(g);
            if healthy {
                WAKE_COUNT.fetch_add(1, Ordering::Relaxed);
                publish_power_event("power.wake", spec, json!({ "ok": true }));
                tracing::info!(service = spec.canonical, "[power] {} despertado", spec.canonical);
                json!({
                    "ok": true,
                    "service": spec.canonical,
                    "state": "active",
                    "woke": true,
                })
            } else {
                publish_power_event(
                    "power.wake",
                    spec,
                    json!({ "ok": false, "error": "health_timeout" }),
                );
                json!({
                    "ok": false,
                    "service": spec.canonical,
                    "state": "waking",
                    "woke": true,
                    "error": "health_timeout",
                })
            }
        }
        Err(e) => {
            let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
            if let Some(rt) = g.services.get_mut(spec.canonical) {
                rt.state = PowerState::Asleep; // pm2 falló → sigue dormido
                rt.state_since = Instant::now();
            }
            drop(g);
            json!({
                "ok": false,
                "service": spec.canonical,
                "state": "asleep",
                "error": "pm2_start_failed",
                "detail": e,
            })
        }
    }
}

// ─── Primitivas PM2 para orquestación (ServiceGuardian, rebuild) ──────
//
// A diferencia de sleep_now/ensure, estas NO consultan `mode`: son
// acciones explícitas de callers ya autorizados (approval-gated).
// PM2 es el único dueño del lifecycle — ServiceGuardian delega acá en
// vez de kill+spawn binario suelto, que duplicaría el proceso.

/// true si el nombre resuelve a un servicio gobernado (todos tienen
/// pm2_app — incluso los never_sleep como :8084).
pub fn is_pm2_managed(name: &str) -> bool {
    spec_for(name).is_some()
}

/// pm2 stop crudo + estado Asleep. Para rebuild (liberar el .exe en
/// Windows) — el caller debe llamar `pm2_start` después.
pub async fn pm2_stop(name: &str) -> Result<(), String> {
    let Some(spec) = spec_for(name) else {
        return Err(format!("unknown_service: {name}"));
    };
    pm2(&["stop", spec.pm2_app]).await?;
    let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
    if let Some(rt) = g.services.get_mut(spec.canonical) {
        rt.state = PowerState::Asleep;
        rt.state_since = Instant::now();
    }
    Ok(())
}

/// pm2 start + health poll + estado Active/Waking.
pub async fn pm2_start(name: &str) -> Result<bool, String> {
    let Some(spec) = spec_for(name) else {
        return Err(format!("unknown_service: {name}"));
    };
    pm2(&["start", spec.pm2_app]).await?;
    let healthy = wait_healthy(spec).await;
    set_state_after_boot(spec, healthy);
    Ok(healthy)
}

/// pm2 restart + health poll + estado. Cubre los 3 casos: asleep
/// (levanta la app detenida), active sana (restart limpio) y colgada
/// (pm2 mata y relanza).
pub async fn pm2_restart(name: &str) -> Result<bool, String> {
    let Some(spec) = spec_for(name) else {
        return Err(format!("unknown_service: {name}"));
    };
    pm2(&["restart", spec.pm2_app]).await?;
    let healthy = wait_healthy(spec).await;
    set_state_after_boot(spec, healthy);
    publish_power_event(
        "power.restart",
        spec,
        json!({ "healthy": healthy, "via": "pm2_restart" }),
    );
    Ok(healthy)
}

async fn wait_healthy(spec: &'static ServiceSpec) -> bool {
    let deadline = Instant::now() + Duration::from_secs(wake_timeout_secs());
    while Instant::now() < deadline {
        if probe_health(spec.port, spec.health_path).await {
            return true;
        }
        tokio::time::sleep(Duration::from_millis(500)).await;
    }
    false
}

fn set_state_after_boot(spec: &'static ServiceSpec, healthy: bool) {
    let mut g = governor().lock().unwrap_or_else(|e| e.into_inner());
    if let Some(rt) = g.services.get_mut(spec.canonical) {
        rt.state = if healthy {
            PowerState::Active
        } else {
            PowerState::Waking
        };
        rt.state_since = Instant::now();
        rt.last_used = Instant::now();
        if healthy {
            rt.wake_count += 1;
        }
    }
}

fn publish_power_event(event_name: &str, spec: &'static ServiceSpec, extra: Value) {
    let mut ev = rust_shared_modules::events::AgentEvent::new(event_name, "power-governor");
    ev.task_type = Some("power".to_string());
    ev.payload = json!({
        "service": spec.canonical,
        "pm2_app": spec.pm2_app,
        "port": spec.port,
        "mode": match mode() {
            PowerMode::Off => "off",
            PowerMode::Monitor => "monitor",
            PowerMode::On => "on",
        },
        "extra": extra,
    });
    crate::event_hub::publish_custom(ev);
}

// ─── Tests ─────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    #[test]
    fn never_sleep_services_are_not_dormible() {
        for name in ["express", "landing-next", "rust-autonomous-sidecar", "ws-server"] {
            let spec = spec_for(name).expect("spec");
            assert!(!spec.dormible, "{} no debe ser dormible", name);
        }
    }

    #[test]
    fn aliases_resolve_to_canonical() {
        assert_eq!(spec_for("byebut-media-sidecar").unwrap().canonical, "rust-media-sidecar");
        assert_eq!(spec_for("8087").unwrap().canonical, "rust-prediction-sidecar");
        assert_eq!(spec_for("rust-sidecar").unwrap().canonical, "byebut-sidecar");
        assert_eq!(spec_for("byebut-api").unwrap().canonical, "express");
    }

    #[test]
    fn unknown_service_rejected() {
        assert!(spec_for("no-existe").is_none());
        assert!(!touch("no-existe"));
    }

    #[test]
    fn touch_updates_last_used() {
        assert!(touch("rust-media-sidecar"));
        let g = governor().lock().unwrap();
        let rt = g.services.get("rust-media-sidecar").unwrap();
        assert!(rt.last_used.elapsed().as_secs() < 5);
    }

    #[test]
    fn never_sleep_rejects_manual_sleep() {
        // sleep_now es async; el check de dormible es síncrono —
        // verificamos la spec directamente.
        let spec = spec_for("express").unwrap();
        assert!(!spec.dormible);
    }

    #[test]
    fn prewarm_target_starts_fifteen_minutes_before_next_hour() {
        let before_window = Local.with_ymd_and_hms(2026, 1, 15, 8, 44, 0).single().unwrap();
        let start_window = Local.with_ymd_and_hms(2026, 1, 15, 8, 45, 0).single().unwrap();
        assert_eq!(predicted_prewarm_target(before_window), None);
        assert_eq!(predicted_prewarm_target(start_window).unwrap().0, 9);
    }

    #[test]
    fn prewarm_target_wraps_at_midnight() {
        let now = Local.with_ymd_and_hms(2026, 1, 15, 23, 45, 0).single().unwrap();
        let (target_hour, target_epoch_hour) = predicted_prewarm_target(now).unwrap();
        assert_eq!(target_hour, 0);
        assert!(target_epoch_hour > now.timestamp().div_euclid(3600));
    }

    #[test]
    fn recurring_usage_counts_distinct_local_days_only() {
        let now = Local.with_ymd_and_hms(2026, 1, 15, 10, 0, 0).single().unwrap();
        let sample = |day, hour| {
            let recorded_at = Local.with_ymd_and_hms(2026, 1, day, hour, 0, 0).single().unwrap();
            UsageSample {
                service: "rust-media-sidecar".to_string(),
                recorded_at: recorded_at.to_rfc3339(),
                local_date: recorded_at.format("%Y-%m-%d").to_string(),
                local_hour: hour,
            }
        };
        let samples = vec![
            sample(2, 9),
            sample(2, 9),
            sample(3, 9),
            sample(4, 9),
            sample(5, 8),
        ];
        assert_eq!(
            recurring_usage_days(&samples, "rust-media-sidecar", 9, now),
            3
        );
    }
}
