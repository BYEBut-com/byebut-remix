//! Supervisor de ejecución de agentes — alloys F3.2 + A2.3 (minería
//! alloy, FASE 3a del ALLOY_MASTER_PLAN).
//!
//! Gap que cubre: `execute_for_agent` corría `agent.execute()` inline —
//! un panic dentro del agente tumbaba el futuro del orchestrator entero
//! (y el request HTTP), y no existía límite de reintentos para una task
//! que paniquea en loop (el análisis F marcó el `supervise()` de
//! DeepSeek como busy-loop falso: reintentaba sin budget ni backoff).
//!
//! Modelo (uno-for-one, conservador — A2.4 queda para una iteración
//! futura):
//! - Cada ejecución corre en una `tokio::spawn` propia → el panic llega
//!   como `JoinError::is_panic`, no como unwinding del caller.
//! - Ante panic: `RestartBudget` por agente (ventana deslizante, máx N
//!   restarts) + `RestartPolicy` (backoff exponencial con full jitter).
//!   Presupuesto agotado → `SubagentResult::failure` honesto, no loop.
//! - `wall_budget` se aplica por intento: timeout → `handle.abort()`
//!   (cancelación real del agente, mismo efecto que el drop anterior).
//! - Éxito (cualquier `SubagentResult`, incluso `success:false`) resetea
//!   el contador de panics consecutivos — el backoff mide crashes, no
//!   fallos de negocio.
//!
//! Estado: `Mutex<HashMap<agent, Arc<Mutex<AgentGuard>>>>` proceso-local.
//! Un restart-budget persistido cross-proceso no aplica acá (los agentes
//! son futures in-process, no procesos) — el equivalente persistido es
//! el circuit breaker de ServiceGuardianAgent.

use super::SubagentResult;
use rust_shared_modules::common::restart_budget::{Lcg, RestartBudget, RestartPolicy};
use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

/// Presupuesto default: 3 restarts por agente cada 10 minutos.
/// Overrides: `BYEBUT_AGENT_RESTART_MAX`, `BYEBUT_AGENT_RESTART_WINDOW_SECS`.
const DEFAULT_MAX_RESTARTS: u32 = 3;
const DEFAULT_WINDOW_SECS: u64 = 600;
/// Backoff por panic consecutivo: ~U(0, 250ms * 2^n) capeado en 8s.
const BACKOFF_BASE: Duration = Duration::from_millis(250);
const BACKOFF_CAP: Duration = Duration::from_secs(8);

/// Futuro de ejecución de un agente — 'static porque el supervisor lo
/// spawnea (posee su agente clonado + task clonado).
pub type AgentFuture = std::pin::Pin<Box<dyn std::future::Future<Output = SubagentResult> + Send>>;

struct AgentGuard {
    budget: RestartBudget,
    policy: RestartPolicy,
    /// Panics consecutivos desde el último resultado retornado —
    /// indexa el backoff exponencial.
    consecutive_panics: u32,
    rng: Lcg,
}

impl AgentGuard {
    fn with_limits(name: &str, window_secs: u64, max_restarts: u32) -> Self {
        Self {
            budget: RestartBudget::new(Duration::from_secs(window_secs), max_restarts),
            policy: RestartPolicy::new(BACKOFF_BASE, BACKOFF_CAP),
            consecutive_panics: 0,
            rng: Lcg::new(seed_for(name)),
        }
    }
}

fn env_u64(name: &str, default: u64) -> u64 {
    std::env::var(name)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

fn env_u32(name: &str, default: u32) -> u32 {
    std::env::var(name)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

/// Seed determinista por nombre de agente (FNV-1a 64-bit) — cada agente
/// tiene su propia secuencia de jitter, reproducible entre procesos.
fn seed_for(name: &str) -> u64 {
    let mut h = 0xcbf29ce484222325u64;
    for b in name.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

/// "Ahora" lógico para el RestartBudget: duración desde UNIX_EPOCH.
/// El budget es por proceso y la ventana es de minutos — el salto de
/// reloj del sistema es un riesgo aceptado y documentado (mismo criterio
/// que el circuit breaker persistido de ServiceGuardian, que usa
/// chrono::Utc).
fn logical_now() -> Duration {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
}

fn guards() -> &'static Mutex<HashMap<String, Arc<Mutex<AgentGuard>>>> {
    static GUARDS: OnceLock<Mutex<HashMap<String, Arc<Mutex<AgentGuard>>>>> = OnceLock::new();
    GUARDS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn guard_for(agent_name: &str) -> Arc<Mutex<AgentGuard>> {
    let mut map = guards().lock().unwrap_or_else(|e| e.into_inner());
    map.entry(agent_name.to_string())
        .or_insert_with(|| {
            Arc::new(Mutex::new(AgentGuard::with_limits(
                agent_name,
                env_u64("BYEBUT_AGENT_RESTART_WINDOW_SECS", DEFAULT_WINDOW_SECS),
                env_u32("BYEBUT_AGENT_RESTART_MAX", DEFAULT_MAX_RESTARTS),
            )))
        })
        .clone()
}

/// Extrae el mensaje de un panic-payload (String o &str) para logging.
fn panic_message(payload: Box<dyn std::any::Any + Send>) -> String {
    if let Some(s) = payload.downcast_ref::<&str>() {
        (*s).to_string()
    } else if let Some(s) = payload.downcast_ref::<String>() {
        s.clone()
    } else {
        "non-string panic payload".to_string()
    }
}

/// Ejecuta `factory()` bajo supervisión: panic → restart con budget +
/// backoff; wall_budget → abort del intento. Nunca propaga el panic al
/// caller — lo convierte en `SubagentResult::failure` cuando el
/// presupuesto se agota.
///
/// `factory` se invoca una vez por intento y debe devolver un future
/// 'static nuevo cada vez (el caller clona agente + task adentro).
pub async fn execute_guarded<F>(
    agent_name: &str,
    task_id: &str,
    wall_budget_ms: Option<u64>,
    factory: F,
) -> SubagentResult
where
    F: Fn() -> AgentFuture + Send + Sync,
{
    let guard = guard_for(agent_name);
    supervise_loop(agent_name, task_id, wall_budget_ms, factory, &guard).await
}

async fn supervise_loop<F>(
    agent_name: &str,
    task_id: &str,
    wall_budget_ms: Option<u64>,
    factory: F,
    guard: &Mutex<AgentGuard>,
) -> SubagentResult
where
    F: Fn() -> AgentFuture + Send + Sync,
{
    let start = std::time::Instant::now();

    loop {
        let mut handle = tokio::spawn(factory());
        let joined = if let Some(ms) = wall_budget_ms {
            match tokio::time::timeout(Duration::from_millis(ms), &mut handle).await {
                Ok(j) => j,
                Err(_) => {
                    // Mismo efecto que el drop del future anterior:
                    // cancelación real de la task del agente.
                    handle.abort();
                    return SubagentResult::failure(
                        task_id.to_string(),
                        agent_name.to_string(),
                        format!("wall_budget exceeded: {}ms", ms),
                        start.elapsed().as_millis() as u64,
                    );
                }
            }
        } else {
            handle.await
        };

        match joined {
            Ok(result) => {
                // Cualquier resultado retornado (éxito o fallo de
                // negocio) resetea la racha de panics — el backoff mide
                // crashes, no resultados.
                if let Ok(mut g) = guard.lock() {
                    g.consecutive_panics = 0;
                }
                return result;
            }
            Err(err) if err.is_panic() => {
                let msg = panic_message(err.into_panic());
                let now = logical_now();
                let decision = {
                    let mut g = guard.lock().unwrap_or_else(|e| e.into_inner());
                    if !g.budget.allow(agent_name, now) {
                        None
                    } else {
                        g.budget.record(agent_name, now);
                        g.consecutive_panics = g.consecutive_panics.saturating_add(1);
                        let idx = g.consecutive_panics.saturating_sub(1);
                        let policy = g.policy; // Copy — evita doble borrow de g
                        Some(policy.delay_jittered(idx, &mut g.rng))
                    }
                };
                match decision {
                    Some(delay) => {
                        tracing::warn!(
                            agent = %agent_name,
                            task_id = %task_id,
                            panic = %msg,
                            backoff_ms = delay.as_millis() as u64,
                            "[Supervisor] agent panicked — restart con backoff"
                        );
                        tokio::time::sleep(delay).await;
                        continue;
                    }
                    None => {
                        tracing::error!(
                            agent = %agent_name,
                            task_id = %task_id,
                            panic = %msg,
                            "[Supervisor] restart_budget exhausted — agent dado por caído"
                        );
                        return SubagentResult::failure(
                            task_id.to_string(),
                            agent_name.to_string(),
                            format!(
                                "restart_budget_exhausted: agent '{}' panicked repetidamente (presupuesto de restarts agotado)",
                                agent_name
                            ),
                            start.elapsed().as_millis() as u64,
                        );
                    }
                }
            }
            Err(err) => {
                // JoinError no-panic (cancelación externa): no es
                // reintentable por el supervisor — reportar y salir.
                return SubagentResult::failure(
                    task_id.to_string(),
                    agent_name.to_string(),
                    format!("agent task aborted: {}", err),
                    start.elapsed().as_millis() as u64,
                );
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    fn ok_future(task_id: &str, agent: &str) -> AgentFuture {
        let t = task_id.to_string();
        let a = agent.to_string();
        Box::pin(async move {
            SubagentResult::success(t, a, serde_json::json!({"ok": true}), 1)
        })
    }

    fn panic_future(task_id: &str, agent: &str) -> AgentFuture {
        let t = task_id.to_string();
        let a = agent.to_string();
        Box::pin(async move {
            let _ = (t, a);
            panic!("boom de test");
        })
    }

    #[tokio::test]
    async fn panic_then_success_recovers_within_budget() {
        let guard = Mutex::new(AgentGuard::with_limits("test-agent", 60, 3));
        let calls = AtomicU32::new(0);
        let result = supervise_loop(
            "test-agent",
            "task-1",
            None,
            || {
                if calls.fetch_add(1, Ordering::SeqCst) == 0 {
                    panic_future("task-1", "test-agent")
                } else {
                    ok_future("task-1", "test-agent")
                }
            },
            &guard,
        )
        .await;
        assert!(result.success);
        assert_eq!(calls.load(Ordering::SeqCst), 2);
    }

    #[tokio::test]
    async fn budget_exhaustion_returns_failure_not_loop() {
        let guard = Mutex::new(AgentGuard::with_limits("test-agent", 60, 1));
        let calls = AtomicU32::new(0);
        let result = supervise_loop(
            "test-agent",
            "task-2",
            None,
            || {
                calls.fetch_add(1, Ordering::SeqCst);
                panic_future("task-2", "test-agent")
            },
            &guard,
        )
        .await;
        assert!(!result.success);
        let err = result.error.unwrap_or_default();
        assert!(err.contains("restart_budget_exhausted"), "err: {}", err);
        // 1 intento inicial + 1 restart permitido = 2 ejecuciones.
        assert_eq!(calls.load(Ordering::SeqCst), 2);
    }

    #[tokio::test]
    async fn wall_budget_aborts_slow_agent() {
        let guard = Mutex::new(AgentGuard::with_limits("test-agent", 60, 3));
        let result = supervise_loop(
            "test-agent",
            "task-3",
            Some(20),
            || {
                Box::pin(async move {
                    tokio::time::sleep(Duration::from_secs(5)).await;
                    SubagentResult::success(
                        "task-3".to_string(),
                        "test-agent".to_string(),
                        serde_json::json!({}),
                        5000,
                    )
                })
            },
            &guard,
        )
        .await;
        assert!(!result.success);
        assert!(result
            .error
            .unwrap_or_default()
            .contains("wall_budget exceeded"));
    }

    #[tokio::test]
    async fn success_resets_consecutive_panics() {
        let guard = Mutex::new(AgentGuard::with_limits("test-agent", 60, 5));
        // panic → retry → éxito: el éxito resetea la racha de panics.
        let seq = AtomicU32::new(0);
        let result = supervise_loop(
            "test-agent",
            "task-4",
            None,
            || {
                if seq.fetch_add(1, Ordering::SeqCst) == 0 {
                    panic_future("task-4", "test-agent")
                } else {
                    ok_future("task-4", "test-agent")
                }
            },
            &guard,
        )
        .await;
        assert!(result.success);
        let g = guard.lock().unwrap();
        assert_eq!(g.consecutive_panics, 0, "éxito debe resetear la racha");
        // El panic sí consumió presupuesto (1 restart usado de 5).
        assert_eq!(g.budget.count("test-agent", logical_now()), 1);
    }
}
