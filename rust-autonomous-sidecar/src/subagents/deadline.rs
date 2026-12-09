//! Deadline propagation — alloys B6.1/B6.2/B6.3 (minería alloy,
//! FASE 3d del ALLOY_MASTER_PLAN).
//!
//! ## Problema (B6)
//!
//! `wall_budget_ms` es un timeout PLANO por agente: en una chain o un
//! dúo cada hijo recibía su presupuesto completo del contrato y la
//! ejecución total podía exceder cualquier deadline del request — si el
//! padre tenía 60s y el hijo A consumía 50s, el hijo B igual recibía
//! sus 60s.
//!
//! ## Solución: presupuesto divisible = deadline absoluto propagado
//!
//! - `deadline_ms` (parameters del request): presupuesto TOTAL relativo
//!   en milisegundos para toda la ejecución (chain, dúo o directa).
//! - `deadline_at_ms` (parameters, interno): deadline ABSOLUTO en unix
//!   epoch ms. Se calcula una vez (`now + deadline_ms`) y viaja en
//!   `task.parameters` — las chains lo inyectan por step y los dúos lo
//!   heredan vía `stripped_parameters` (no es key de orquestación).
//! - Cada `execute_for_agent` (choke point único) hace dos cosas:
//!   1. **Rechazo O(1)** si el deadline ya expiró → `deadline_exceeded`
//!      sin ejecutar nada (B6.3).
//!   2. **Cap del wall_budget**: `min(contrato_del_agente, restante)`.
//!      El restante se re-evalúa por intento de retry dentro del core
//!      del middleware — un retry tampoco puede exceder el deadline.
//!
//! La división es POR CONSUMO, no por reparto equitativo: cada hijo
//! recibe `min(su_budget, restante)` y el restante mengua con lo ya
//! gastado — los pasos tardíos heredan lo que sobra. Un split parejo
//! (`remaining/pasos_restantes`) se evaluó y se descartó: las chains
//! son heterogéneas (un ContextBroker lento + un veredicto rápido) y
//! castigar al paso rápido para "reservar" presupuesto al lento
//! desperdicia budget cuando los pasos rápidos terminan antes.
//!
//! ## Reloj
//!
//! `SystemTime`/UNIX_EPOCH en ms — misma convención "logical_now" del
//! supervisor y del retry budget: el salto de reloj del sistema es un
//! riesgo aceptado y documentado (los deadlines son budgets de minutos,
//! no de monotonía fina; `Instant` no es serializable y Task cruza
//! boundaries serde).
//!
//! ## Alcance
//!
//! - `execute()` convierte `deadline_ms` → `deadline_at_ms` una sola
//!   vez, antes de despachar a chain/duo/directo.
//! - `execute_for_agent` también acepta `deadline_ms` suelto (fallback
//!   para callers directos que no pasan por `execute()`: endpoints de
//!   repair, `goal_pipeline`, benches). Ahí el budget es relativo a
//!   ESA ejecución — no se propaga a nada porque no hay hijos.
//! - `deadline_at_ms` tiene precedencia sobre `deadline_ms` si llegan
//!   ambos (el absoluto propagado es autoritativo).
//! - Keys `deadline_ms`/`deadline_at_ms` se strippean del task que ve
//!   el agente (`META_KEYS` en execute_for_agent) — los schemas
//!   estrictos (`deny_unknown_fields`) no se contaminan.
//! - `goal_pipeline` construye sus tasks desde cero: un deadline del
//!   request raíz NO se propaga a plan/broker/steps internos (quedó
//!   afuera — documentado en el reporte FASE 3d).

use super::{SubagentResult, Task};
use serde_json::json;
use std::collections::HashMap;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// Budget TOTAL relativo del request, en ms (`parameters.deadline_ms`).
pub const REQUEST_BUDGET_KEY: &str = "deadline_ms";
/// Deadline absoluto propagado, unix epoch ms (`parameters.deadline_at_ms`).
pub const DEADLINE_KEY: &str = "deadline_at_ms";

fn now_unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn param_ms(params: &HashMap<String, serde_json::Value>, key: &str) -> Option<u64> {
    params.get(key).and_then(|v| {
        v.as_u64()
            .or_else(|| v.as_f64().map(|f| f.max(0.0) as u64))
    })
}

/// Deadline absoluto: instante (unix epoch ms) contra el que se mide
/// el presupuesto restante. `Copy` — viaja barato por specs/clones.
#[derive(Clone, Copy, Debug)]
pub struct Deadline {
    at_unix_ms: u64,
}

impl Deadline {
    /// Deadline a `d` de distancia desde ahora.
    pub fn after(d: Duration) -> Self {
        Self::at_unix_ms(now_unix_ms().saturating_add(d.as_millis() as u64))
    }

    pub fn at_unix_ms(ms: u64) -> Self {
        Self { at_unix_ms: ms }
    }

    pub fn unix_ms(self) -> u64 {
        self.at_unix_ms
    }

    /// Tiempo restante, saturante en cero si ya expiró.
    pub fn remaining(&self) -> Duration {
        let now = now_unix_ms();
        if now >= self.at_unix_ms {
            Duration::ZERO
        } else {
            Duration::from_millis(self.at_unix_ms - now)
        }
    }

    pub fn remaining_ms(&self) -> u64 {
        self.remaining().as_millis() as u64
    }

    /// Rechazo O(1) pre-invocación (B6.3).
    pub fn expired(&self) -> bool {
        self.remaining().is_zero()
    }

    /// Presupuesto efectivo del hijo: `min(configurado, restante)`.
    /// `configurado = None` (agente sin contrato) → el deadline pasa a
    /// ser su techo. Expirado → `Some(0)` (el fast-fail debería haber
    /// cortado antes; 0 aborta inmediato si llegara al supervisor).
    pub fn cap(self, configured_ms: Option<u64>) -> Option<u64> {
        let rem = self.remaining_ms();
        Some(match configured_ms {
            Some(c) => c.min(rem),
            None => rem,
        })
    }
}

/// Deadline absoluto portado por el task, si lo tiene.
pub fn deadline_of(task: &Task) -> Option<Deadline> {
    param_ms(&task.parameters, DEADLINE_KEY).map(Deadline::at_unix_ms)
}

/// Task clonado con `deadline_ms` convertido a `deadline_at_ms`
/// absoluto (y la key relativa removida para que no se re-procese ni
/// se propague como budget fresco a los hijos). `None` si el task no
/// pide budget o ya porta deadline absoluto (el propagado gana).
pub fn absolute_task(task: &Task) -> Option<Task> {
    if deadline_of(task).is_some() {
        return None;
    }
    let ms = param_ms(&task.parameters, REQUEST_BUDGET_KEY)?;
    if ms == 0 {
        return None;
    }
    let mut t = task.clone();
    t.parameters.remove(REQUEST_BUDGET_KEY);
    let at = now_unix_ms().saturating_add(ms);
    t.parameters.insert(DEADLINE_KEY.to_string(), json!(at));
    Some(t)
}

/// Inyecta el deadline del padre en un task hijo (steps de chain, que
/// arman `parameters` propios y no heredan los del padre). No hace nada
/// si el padre no porta deadline.
pub fn propagate(parent: &Task, child: &mut Task) {
    if let Some(d) = deadline_of(parent) {
        child
            .parameters
            .insert(DEADLINE_KEY.to_string(), json!(d.unix_ms()));
    }
}

/// wall_budget efectivo para una ejecución: `min(contrato, restante)`
/// si hay deadline; el contrato pelado si no. El caller decide el
/// fast-fail con `deadline_of` + `expired` antes de invocar.
pub fn effective_wall_budget(task: &Task, configured_ms: Option<u64>) -> Option<u64> {
    match deadline_of(task) {
        Some(d) => d.cap(configured_ms),
        None => configured_ms,
    }
}

/// Fallo honesto `deadline_exceeded` — nunca ejecuta el agente.
pub fn exceeded_result(task: &Task, agent_name: &str, elapsed_ms: u64) -> SubagentResult {
    SubagentResult::failure(
        task.task_id.clone(),
        agent_name.to_string(),
        "deadline_exceeded: request deadline exhausted".to_string(),
        elapsed_ms,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::subagents::{Subagent, SubagentOrchestrator};
    use async_trait::async_trait;
    use serde_json::Value;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;

    fn task_with(params: &[(&str, Value)]) -> Task {
        let mut parameters = HashMap::new();
        for (k, v) in params {
            parameters.insert(k.to_string(), v.clone());
        }
        Task {
            task_id: "dl-test".into(),
            task_type: "test".into(),
            parameters,
            context: None,
            required_capability: None,
            agent_name: None,
        }
    }

    // ── Deadline unitario ────────────────────────────────────────

    #[test]
    fn deadline_remaining_and_expiry() {
        let d = Deadline::after(Duration::from_millis(50));
        assert!(!d.expired());
        assert!(d.remaining_ms() > 0 && d.remaining_ms() <= 50);
        let past = Deadline::at_unix_ms(now_unix_ms().saturating_sub(1));
        assert!(past.expired());
        assert_eq!(past.remaining(), Duration::ZERO);
        assert_eq!(past.remaining_ms(), 0);
    }

    #[test]
    fn deadline_cap_is_min_of_configured_and_remaining() {
        let d = Deadline::after(Duration::from_secs(100));
        // configurado menor que restante → gana configurado
        assert_eq!(d.cap(Some(5_000)), Some(5_000));
        // restante menor que configurado → gana restante (~100s < 200s)
        let capped = d.cap(Some(200_000)).unwrap();
        assert!(capped > 90_000 && capped <= 100_000, "cap={capped}");
        // sin contrato → el deadline ES el presupuesto
        let capped_none = d.cap(None).unwrap();
        assert!(capped_none > 90_000 && capped_none <= 100_000);
        // expirado → 0
        let past = Deadline::at_unix_ms(1);
        assert_eq!(past.cap(Some(9_999)), Some(0));
    }

    #[test]
    fn absolute_task_converts_relative_budget() {
        let t = task_with(&[(REQUEST_BUDGET_KEY, json!(10_000))]);
        let scoped = absolute_task(&t).expect("debe convertir");
        assert!(scoped.parameters.get(REQUEST_BUDGET_KEY).is_none());
        let d = deadline_of(&scoped).expect("deadline_at_ms inyectado");
        let rem = d.remaining_ms();
        assert!(rem > 9_000 && rem <= 10_000, "rem={rem}");
        // Idempotente: ya absoluto → None.
        assert!(absolute_task(&scoped).is_none());
        // Sin budget → None.
        assert!(absolute_task(&task_with(&[])).is_none());
        assert!(absolute_task(&task_with(&[(REQUEST_BUDGET_KEY, json!(0))])).is_none());
    }

    #[test]
    fn propagate_copies_deadline_to_child() {
        let parent = task_with(&[(DEADLINE_KEY, json!(123_456_789u64))]);
        let mut child = task_with(&[("foo", json!(1))]);
        propagate(&parent, &mut child);
        assert_eq!(
            child.parameters.get(DEADLINE_KEY).and_then(|v| v.as_u64()),
            Some(123_456_789)
        );
        // Padre sin deadline → hijo intacto.
        let mut orphan = task_with(&[]);
        propagate(&task_with(&[]), &mut orphan);
        assert!(deadline_of(&orphan).is_none());
    }

    // ── Integración: chain con deadline ──────────────────────────

    /// El chain orchestrator llama `nervio_hook::handoff`, que por default
    /// pega HTTP real a :8080 — los mocks no deben depender del sidecar.
    /// Mismo patrón que `DuoTestGuard`: hook off + lock para no pisar
    /// tests paralelos que toggleen la misma env var.
    static NERVIO_TEST_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

    struct NervioOffGuard {
        _lock: std::sync::MutexGuard<'static, ()>,
        previous: Option<std::ffi::OsString>,
    }

    impl NervioOffGuard {
        fn new() -> Self {
            let lock = NERVIO_TEST_LOCK.lock().unwrap();
            let previous = std::env::var_os("BYEBUT_NERVIO_HOOK");
            std::env::set_var("BYEBUT_NERVIO_HOOK", "off");
            Self {
                _lock: lock,
                previous,
            }
        }
    }

    impl Drop for NervioOffGuard {
        fn drop(&mut self) {
            if let Some(value) = self.previous.take() {
                std::env::set_var("BYEBUT_NERVIO_HOOK", value);
            } else {
                std::env::remove_var("BYEBUT_NERVIO_HOOK");
            }
        }
    }

    /// Agente mock: duerme `sleep_ms` o retorna ok; cuenta invocaciones.
    struct MockAgent {
        name: String,
        sleep_ms: u64,
        calls: Arc<AtomicUsize>,
    }

    #[async_trait]
    impl Subagent for MockAgent {
        async fn execute(&self, task: &Task) -> SubagentResult {
            self.calls.fetch_add(1, Ordering::SeqCst);
            if self.sleep_ms > 0 {
                tokio::time::sleep(Duration::from_millis(self.sleep_ms)).await;
            }
            SubagentResult::success(
                task.task_id.clone(),
                self.name.clone(),
                json!({"ok": true}),
                1,
            )
        }
        fn name(&self) -> String {
            self.name.clone()
        }
        fn capabilities(&self) -> Vec<String> {
            vec![]
        }
        fn priority(&self) -> u32 {
            0
        }
        fn clone_box(&self) -> Box<dyn Subagent> {
            Box::new(Self {
                name: self.name.clone(),
                sleep_ms: self.sleep_ms,
                calls: self.calls.clone(),
            })
        }
    }

    fn orch_with(agents: Vec<(&str, u64)>) -> (SubagentOrchestrator, Vec<Arc<AtomicUsize>>) {
        let mut orch = SubagentOrchestrator::new_without_predictor();
        let mut counters = Vec::new();
        for (name, sleep_ms) in agents {
            let calls = Arc::new(AtomicUsize::new(0));
            orch.agents.insert(
                name.to_string(),
                Box::new(MockAgent {
                    name: name.to_string(),
                    sleep_ms,
                    calls: calls.clone(),
                }),
            );
            counters.push(calls);
        }
        (orch, counters)
    }

    fn chain_task(deadline_ms: u64) -> Task {
        let mut parameters = HashMap::new();
        parameters.insert(REQUEST_BUDGET_KEY.to_string(), json!(deadline_ms));
        parameters.insert("chain".to_string(), json!([
            {"agent_name": "SleepyAgent"},
            {"agent_name": "TailAgent"},
        ]));
        Task {
            task_id: "dl-chain".into(),
            task_type: "test".into(),
            parameters,
            context: None,
            required_capability: None,
            agent_name: Some("BaseAgent".into()),
        }
    }

    #[tokio::test]
    async fn chain_first_step_consumes_budget_second_gets_deadline_exceeded() {
        let (orch, counters) = orch_with(vec![
            ("BaseAgent", 0),
            ("SleepyAgent", 60_000), // nunca termina dentro del deadline
            ("TailAgent", 0),
        ]);
        // 2s de budget total: base ~0ms, Sleepy aborta por wall_budget
        // al consumirse el restante, Tail encuentra el deadline expirado
        // → fast-fail sin ejecutar. 150ms original era flaky: el overhead
        // por step (selección + events + learning) superaba el budget en
        // máquinas cargadas y Sleepy veía deadline_exceeded en vez de
        // wall_budget exceeded.
        let _nervio_off = NervioOffGuard::new();
        let res = orch.execute(&chain_task(2_000)).await;
        assert!(!res.success);
        let steps = res.result["chain_results"].as_array().unwrap();
        assert_eq!(steps.len(), 3);
        assert!(steps[0]["success"].as_bool().unwrap(), "base ok: {steps:?}");
        let step1_err = steps[1]["error"].as_str().unwrap_or("");
        assert!(
            step1_err.contains("wall_budget exceeded"),
            "step1 debe morir por wall_budget (restante del deadline): {step1_err}"
        );
        let step2_err = steps[2]["error"].as_str().unwrap_or("");
        assert!(
            step2_err.contains("deadline_exceeded"),
            "step2 debe fast-fallear con deadline_exceeded: {step2_err}"
        );
        // TailAgent NUNCA ejecutó su future — rechazo O(1) pre-invocación.
        assert_eq!(counters[2].load(Ordering::SeqCst), 0, "TailAgent no debe correr");
        assert!(counters[1].load(Ordering::SeqCst) >= 1, "SleepyAgent sí corrió");
    }

    #[tokio::test]
    async fn chain_with_generous_deadline_runs_all_steps() {
        let (orch, counters) = orch_with(vec![
            ("BaseAgent", 0),
            ("SleepyAgent", 1),
            ("TailAgent", 0),
        ]);
        let _nervio_off = NervioOffGuard::new();
        let res = orch.execute(&chain_task(30_000)).await;
        assert!(res.success, "chain debería converger: {:?}", res.error);
        for c in &counters {
            assert_eq!(c.load(Ordering::SeqCst), 1);
        }
    }

    #[tokio::test]
    async fn expired_deadline_fails_fast_without_running_agent() {
        let (orch, counters) = orch_with(vec![("MockAgent", 0)]);
        // deadline_at_ms en el pasado → rechazo O(1).
        let past = now_unix_ms().saturating_sub(1_000);
        let mut task = task_with(&[(DEADLINE_KEY, json!(past))]);
        task.agent_name = Some("MockAgent".into());
        let res = orch.execute_for_agent(&task, Some("MockAgent")).await;
        assert!(!res.success);
        assert!(res.error.unwrap().contains("deadline_exceeded"));
        assert_eq!(counters[0].load(Ordering::SeqCst), 0, "agente no debe ejecutarse");
    }

    #[tokio::test]
    async fn deadline_caps_uncontracted_agent_wall_budget() {
        // MockAgent no tiene contrato → wall_budget None. Con deadline
        // de 120ms el supervisor lo aborta igual: el deadline ES el
        // techo para agentes sin energy budget.
        let (orch, _counters) = orch_with(vec![("MockAgent", 60_000)]);
        let mut task = task_with(&[(REQUEST_BUDGET_KEY, json!(120))]);
        task.agent_name = Some("MockAgent".into());
        let res = orch.execute_for_agent(&task, Some("MockAgent")).await;
        assert!(!res.success);
        let err = res.error.unwrap_or_default();
        assert!(
            err.contains("wall_budget exceeded"),
            "deadline debe actuar como wall_budget para agente sin contrato: {err}"
        );
    }

    #[test]
    fn effective_wall_budget_passthrough_without_deadline() {
        let t = task_with(&[]);
        assert_eq!(effective_wall_budget(&t, Some(9_999)), Some(9_999));
        assert_eq!(effective_wall_budget(&t, None), None);
    }
}
