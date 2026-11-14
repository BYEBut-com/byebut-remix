//! MirrorAutonomyTask — Fase 3 del Code Mirror: disparador autónomo.
//!
//! Se registra en el `TickScheduler` (grupo Automation, 50ms, deferrable).
//! Cada `MIRROR_INTERVAL_SECS` (default 6h) dispara un ciclo completo:
//! snapshot → options → según la autonomía global del swarm:
//!
//! - `Off` / `Shadow` → solo reporta (snapshot + options persistidos).
//! - `Assisted` / `Full` → despacha las top-N opciones como
//!   `CodeImprovementRequest` al `CodeImprovementAgent`. La autonomía del
//!   agente (Shadow = propone, Assisted/Full = aplica con tests+rollback)
//!   decide qué pasa después — el espejo nunca bypasea esas capas.
//!
//! `tick()` es síncrono por contrato del scheduler: el trabajo pesado se
//! lanza con `tokio::spawn` y el tick retorna de inmediato.

use crate::agent_interface::code_inspector::FindingCategory;
use crate::mirror::{ImprovementOption, MirrorService};
use crate::swarm::agents::ImprovementTask;
use crate::swarm::types::{
    AgentRole, AutonomyLevel, CorrelationId, MessagePriority, SwarmMessage, SwarmMessagePayload,
    DEFAULT_TENANT_ID,
};
use crate::swarm::SwarmOrchestrator;
use crate::tick_scheduler::{TickGroup, TickResult, TickTask};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tracing::{error, info, warn};

/// Opciones despachadas por ciclo como máximo (las de mayor priority_score).
const MAX_DISPATCH_PER_CYCLE: usize = 3;

fn mirror_interval() -> Duration {
    let secs = std::env::var("MIRROR_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(6 * 3600);
    Duration::from_secs(secs)
}

fn option_description(option: &ImprovementOption) -> String {
    let mut p = format!(
        "{} ({:?}) in {}:{} — {}",
        option.title, option.category, option.file_path, option.line_start, option.description
    );
    if let Some(fix) = &option.suggested_fix {
        p.push_str(&format!(" Suggested fix: {}", fix));
    }
    p
}

/// Construye el `SwarmMessage` que entrega una opción al CodeImprovementAgent.
/// Compartido entre `POST /mirror/apply` y este task autónomo.
/// `task_hint` (opcional) reemplaza la descripción derivada del finding.
pub fn build_option_message(option: &ImprovementOption, task_hint: Option<String>) -> SwarmMessage {
    let description = task_hint.unwrap_or_else(|| option_description(option));
    let task = match option.category {
        FindingCategory::Security => ImprovementTask::SecurityEnhancement { description },
        FindingCategory::BugRisk => ImprovementTask::BugFix { description },
        FindingCategory::Performance => ImprovementTask::PerformanceOptimization { description },
        FindingCategory::CodeQuality => ImprovementTask::Refactoring { description },
        FindingCategory::SEO | FindingCategory::Accessibility => ImprovementTask::Custom {
            prompt: description,
        },
    };
    let task_json = serde_json::to_string(&task).unwrap_or_else(|_| {
        serde_json::to_string(&ImprovementTask::Custom {
            prompt: option_description(option),
        })
        .unwrap_or_default()
    });

    SwarmMessage {
        correlation_id: CorrelationId::new(),
        tenant_id: DEFAULT_TENANT_ID.to_string(),
        sender: AgentRole::Orchestrator,
        // El agente se registra bajo AgentRole::Habit (su SwarmAgent::role()).
        recipient: Some(AgentRole::Habit),
        priority: MessagePriority::Normal,
        timestamp_ms: chrono::Utc::now().timestamp_millis() as u64,
        payload: SwarmMessagePayload::CodeImprovementRequest {
            task: task_json,
            file_path: option.file_path.clone(),
        },
    }
}

/// Intervalo entre mediciones de precisión (default 24h). Como el
/// sampleo es determinista por snapshot, re-juzgar el mismo contenido no
/// aporta — el intervalo evita gastar LLM calls al pedo.
fn precision_interval() -> Duration {
    let secs = std::env::var("MIRROR_PRECISION_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(24 * 3600);
    Duration::from_secs(secs)
}

fn precision_sample() -> usize {
    std::env::var("MIRROR_PRECISION_SAMPLE")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(3)
        .clamp(1, 50)
}

/// Corre `measure_precision` si corresponde (pasó el intervalo desde el
/// último reporte). Best-effort: sin LLM o si falla, solo loguea — la
/// medición nunca rompe el ciclo del espejo.
async fn maybe_run_precision(service: &Arc<MirrorService>, snapshot_id: &str) {
    let due = match service.precision_history() {
        Ok(reports) => match reports.last() {
            Some(r) => match chrono::DateTime::parse_from_rfc3339(&r.measured_at) {
                Ok(t) => {
                    let age = chrono::Utc::now().signed_duration_since(t);
                    age.to_std()
                        .map(|e| e > precision_interval())
                        .unwrap_or(true)
                }
                Err(_) => true,
            },
            None => true,
        },
        Err(_) => true,
    };
    if !due {
        return;
    }

    match service.measure_precision(precision_sample()).await {
        Ok(report) => {
            info!(
                "[MirrorAutonomy] precision measured: {} judged, overall={:?}",
                report.judged, report.overall_precision
            );
            let payload = format!(
                "judged={}|errors={}|overall={:?}",
                report.judged, report.llm_errors, report.overall_precision
            );
            if let Err(e) = service.record_seal("precision", snapshot_id, &payload) {
                warn!("[MirrorAutonomy] failed to seal precision run: {}", e);
            }
        }
        Err(e) => {
            info!("[MirrorAutonomy] precision skipped: {}", e);
        }
    }
}

/// Snapshot → options → dispatch según autonomía del swarm.
async fn run_cycle(service: Arc<MirrorService>, orchestrator: Arc<SwarmOrchestrator>) {
    let snapshot = match service.take_snapshot(None, None).await {
        Ok(s) => s,
        Err(e) => {
            error!("[MirrorAutonomy] snapshot failed: {}", e);
            return;
        }
    };
    info!(
        "[MirrorAutonomy] snapshot {} — {} findings",
        snapshot.snapshot_id,
        snapshot.findings.len()
    );

    let options = match service.latest_options(50) {
        Ok(o) => o,
        Err(e) => {
            error!("[MirrorAutonomy] options failed: {}", e);
            return;
        }
    };

    // Medición de precisión (LLM-as-judge) si pasó el intervalo — alimenta
    // la auto-calibración de `latest_options`. Best-effort, no bloquea.
    maybe_run_precision(&service, &snapshot.snapshot_id).await;

    let autonomy = orchestrator.get_autonomy_level().await;
    info!(
        "[MirrorAutonomy] {} options available, swarm autonomy: {}",
        options.len(),
        autonomy
    );

    // Shadow/Off: el espejo reporta pero no despacha nada.
    if !matches!(autonomy, AutonomyLevel::Assisted | AutonomyLevel::Full) {
        return;
    }

    // Assisted/Full: enriquecer los fixes de las top-N con el LLM (si hay
    // cliente) y despacharlas. La autonomía del agente decide si propone
    // (Shadow) o aplica con tests+rollback.
    let options = service
        .enrich_options(options, MAX_DISPATCH_PER_CYCLE)
        .await;
    let mut dispatched = 0usize;
    for option in options.iter().take(MAX_DISPATCH_PER_CYCLE) {
        let msg = build_option_message(option, None);
        let decisions = orchestrator.dispatch(msg).await;
        if decisions.is_empty() {
            warn!(
                "[MirrorAutonomy] dispatch returned no decisions for option {}",
                option.option_id
            );
        } else {
            dispatched += 1;
        }
    }
    info!(
        "[MirrorAutonomy] cycle complete — dispatched {}/{} options",
        dispatched,
        options.len().min(MAX_DISPATCH_PER_CYCLE)
    );

    // Sellar el ciclo autónomo en la cadena tamper-evident (Fase 4).
    // El snapshot ya quedó sellado dentro de take_snapshot().
    let seal_payload = format!(
        "snapshot={}|dispatched={}",
        snapshot.snapshot_id, dispatched
    );
    if let Err(e) = service.record_seal("autonomous_cycle", &snapshot.snapshot_id, &seal_payload) {
        warn!("[MirrorAutonomy] failed to seal cycle: {}", e);
    }
}

/// Task autónomo del espejo. Barato de tickear: solo chequea intervalo y
/// dispara el ciclo async cuando corresponde.
pub struct MirrorAutonomyTask {
    service: Arc<MirrorService>,
    orchestrator: Arc<SwarmOrchestrator>,
    interval: Duration,
    last_run: Mutex<Instant>,
    cycle_running: Arc<AtomicBool>,
}

impl MirrorAutonomyTask {
    pub fn new(service: Arc<MirrorService>, orchestrator: Arc<SwarmOrchestrator>) -> Self {
        Self {
            service,
            orchestrator,
            interval: mirror_interval(),
            // Arranca "hace una hora" para que el primer tick dispare un ciclo.
            last_run: Mutex::new(Instant::now() - Duration::from_secs(3600)),
            cycle_running: Arc::new(AtomicBool::new(false)),
        }
    }
}

impl TickTask for MirrorAutonomyTask {
    fn tick(&self, _budget_ms: u16) -> TickResult {
        let elapsed = self
            .last_run
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .elapsed();
        if elapsed < self.interval {
            return TickResult::Deferred {
                reason: format!("mirror interval: {:?} remaining", self.interval - elapsed),
            };
        }

        // Un solo ciclo a la vez: si el anterior sigue corriendo (snapshot
        // pesado), diferir al próximo frame.
        if self
            .cycle_running
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return TickResult::Deferred {
                reason: "mirror cycle already running".to_string(),
            };
        }

        *self.last_run.lock().unwrap_or_else(|e| e.into_inner()) = Instant::now();

        let handle = match tokio::runtime::Handle::try_current() {
            Ok(h) => h,
            Err(_) => {
                self.cycle_running.store(false, Ordering::SeqCst);
                return TickResult::Deferred {
                    reason: "no tokio runtime".to_string(),
                };
            }
        };

        // tick() es síncrono: el ciclo corre en background y libera el flag.
        let service = self.service.clone();
        let orchestrator = self.orchestrator.clone();
        let flag = self.cycle_running.clone();
        handle.spawn(async move {
            run_cycle(service, orchestrator).await;
            flag.store(false, Ordering::SeqCst);
        });

        TickResult::Completed { duration_ms: 0 }
    }

    fn can_defer(&self) -> bool {
        true
    }

    fn group(&self) -> TickGroup {
        TickGroup::Automation { budget_ms: 50 }
    }

    fn task_id(&self) -> String {
        "mirror-autonomy".to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent_interface::code_inspector::{CodeInspector, FindingSeverity};
    use crate::mirror::{Effort, OptionStatus};
    use crate::swarm::types::SwarmMessagePayload;

    fn sample_option(category: FindingCategory) -> ImprovementOption {
        ImprovementOption {
            option_id: "test-000".to_string(),
            file_path: "src/foo.rs".to_string(),
            line_start: 10,
            line_end: 20,
            severity: FindingSeverity::Warning,
            category,
            title: "Test finding".to_string(),
            description: "something is wrong".to_string(),
            suggested_fix: Some("fix it".to_string()),
            confidence: 0.9,
            priority_score: 50.0,
            estimated_effort: Effort::Small,
            status: OptionStatus::Proposed,
            rule_precision: None,
        }
    }

    #[test]
    fn build_option_message_maps_categories() {
        let cases = [
            (FindingCategory::Security, "SecurityEnhancement"),
            (FindingCategory::BugRisk, "BugFix"),
            (FindingCategory::Performance, "PerformanceOptimization"),
            (FindingCategory::CodeQuality, "Refactoring"),
            (FindingCategory::SEO, "Custom"),
            (FindingCategory::Accessibility, "Custom"),
        ];
        for (category, expected) in cases {
            let msg = build_option_message(&sample_option(category.clone()), None);
            assert_eq!(msg.recipient, Some(AgentRole::Habit));
            match &msg.payload {
                SwarmMessagePayload::CodeImprovementRequest { task, file_path } => {
                    assert!(
                        task.contains(expected),
                        "{} -> {}",
                        category_str(&category),
                        task
                    );
                    assert_eq!(file_path, "src/foo.rs");
                }
                other => panic!("unexpected payload: {:?}", other),
            }
        }
    }

    fn category_str(c: &FindingCategory) -> String {
        format!("{:?}", c)
    }

    #[test]
    fn build_option_message_task_hint_overrides_description() {
        let msg = build_option_message(
            &sample_option(FindingCategory::BugRisk),
            Some("custom hint".to_string()),
        );
        match &msg.payload {
            SwarmMessagePayload::CodeImprovementRequest { task, .. } => {
                let parsed: ImprovementTask = serde_json::from_str(task).unwrap();
                match parsed {
                    ImprovementTask::BugFix { description } => {
                        assert_eq!(description, "custom hint")
                    }
                    other => panic!("unexpected task: {:?}", other),
                }
            }
            other => panic!("unexpected payload: {:?}", other),
        }
    }

    #[test]
    fn task_metadata() {
        // tick() con runtime spawnea el ciclo; probamos metadata sin ejecutar
        // el ciclo pesado construyendo el task y consultando sus métodos.
        let inspector = Arc::new(tokio::sync::Mutex::new(CodeInspector::new()));
        let service = Arc::new(MirrorService::new(inspector));
        let orchestrator = Arc::new(SwarmOrchestrator::new());
        let task = MirrorAutonomyTask::new(service, orchestrator);

        assert_eq!(task.task_id(), "mirror-autonomy");
        assert!(task.can_defer());
        assert!(matches!(task.group(), TickGroup::Automation { .. }));
    }

    #[tokio::test]
    async fn tick_fires_once_then_defers_within_interval() {
        // Aísla la persistencia del ciclo async en un dir temporal.
        let tmp = std::env::temp_dir().join(format!("mirror_task_test_{}", std::process::id()));
        std::env::set_var("MIRROR_DATA_DIR", &tmp);

        let inspector = Arc::new(tokio::sync::Mutex::new(CodeInspector::new()));
        let service = Arc::new(MirrorService::new(inspector));
        let orchestrator = Arc::new(SwarmOrchestrator::new());
        let task = MirrorAutonomyTask::new(service, orchestrator);

        // Primer tick: dispara el ciclo async (snapshot pesado en background).
        let first = task.tick(50);
        assert!(matches!(
            first,
            TickResult::Completed { .. } | TickResult::Deferred { .. }
        ));

        // Segundo tick inmediato: dentro del intervalo -> Deferred.
        let second = task.tick(50);
        assert!(matches!(second, TickResult::Deferred { .. }));

        std::env::remove_var("MIRROR_DATA_DIR");
        let _ = std::fs::remove_dir_all(&tmp);
    }
}
