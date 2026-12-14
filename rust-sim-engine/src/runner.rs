//! ScenarioRunner: matriz de realidades desde un estado raíz (spec §2.8).
//!
//! Flujo determinista:
//!   1. Crea el universo raíz con `base_laws` + bridge del branch[0].
//!   2. Forkea cada branch restante desde la RAÍZ (mismo punto de partida,
//!      antes de correr nada) con sus leyes y bridge propios.
//!   3. Programa los `scripted_events` de cada rama.
//!   4. Corre cada universo hasta `until_time` y consolida reports+diffs.
//!
//! Mismo spec + seed → mismo `ScenarioResult`, bit a bit.

use serde::{Deserialize, Serialize};

use crate::bridge::SystemBridge;
use crate::engine::SimulationLoop;
use crate::error::{limits, SimError};
use crate::laws::UniverseLaws;
use crate::telemetry::{compare_reports, UniverseReport};
use crate::types::{Seed, SimEvent, SimTime};
use crate::world::UniverseDiff;

/// Una rama del escenario: leyes propias + estímulos scriptados.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScenarioBranch {
    pub name: String,
    /// `None` → usa `base_laws` del spec (rama idéntica a la raíz).
    pub laws: Option<UniverseLaws>,
    /// Eventos iniciales de la rama (ids se asignan al programar).
    pub scripted_events: Vec<SimEvent>,
}

/// Definición completa de un escenario what-if.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScenarioSpec {
    pub name: String,
    /// Semilla maestra — va a `base_laws.seed` si no se pisa por rama.
    pub seed: Seed,
    /// Tiempo de inicio del mundo.
    pub start_time: SimTime,
    /// Horizonte: cada universo corre hasta este SimTime.
    pub until_time: SimTime,
    /// Leyes base (rama sana por defecto).
    pub base_laws: UniverseLaws,
    /// Blob de estado inicial (vacío = default de los bridges).
    pub initial_blob: Vec<u8>,
    /// Ramas del multiverso — la primera es la raíz de referencia.
    pub branches: Vec<ScenarioBranch>,
}

/// Resultado consolidado de una corrida de escenario.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ScenarioResult {
    pub scenario_name: String,
    pub seed: Seed,
    pub until_time: SimTime,
    pub reports: Vec<UniverseReport>,
    pub diffs: Vec<UniverseDiff>,
}

/// Factory de bridges por nombre de rama — el runner no puede clonar
/// `Box<dyn SystemBridge>`, así que el consumidor provee la construcción.
pub type BridgeFactory<'a> = dyn Fn(&str) -> Result<Box<dyn SystemBridge>, SimError> + 'a;

/// Corre escenarios completos sobre un SimulationLoop.
pub struct ScenarioRunner;

impl ScenarioRunner {
    /// Ejecuta `spec` y devuelve el resultado consolidado.
    ///
    /// `make_bridge(branch_name)` debe devolver un bridge fresco por rama —
    /// los forks importan el snapshot dentro del nuevo bridge.
    pub fn run(
        sim: &mut SimulationLoop,
        spec: &ScenarioSpec,
        make_bridge: &BridgeFactory<'_>,
    ) -> Result<ScenarioResult, SimError> {
        if spec.branches.is_empty() {
            return Err(SimError::InvalidParams("scenario sin branches"));
        }
        if spec.branches.len() > limits::MAX_BRANCHES {
            return Err(SimError::LimitExceeded {
                detail: format!("{} branches > MAX_BRANCHES={}", spec.branches.len(), limits::MAX_BRANCHES),
            });
        }

        // 1. Universo raíz = branch[0] con base_laws (o sus laws si pisa).
        let root_branch = &spec.branches[0];
        let root_laws = root_branch.laws.clone().unwrap_or_else(|| spec.base_laws.clone());
        let root_bridge = make_bridge(&root_branch.name)?;
        let root_id = sim.create_universe(
            spec.start_time,
            spec.initial_blob.clone(),
            Box::new(root_laws),
            root_bridge,
        )?;

        // 2. Forks de los demás branches — TODOS desde la raíz, antes de
        //    correr nada (mismo punto de partida = comparación justa).
        let mut universe_ids: Vec<(String, crate::types::UniverseId)> =
            vec![(root_branch.name.clone(), root_id)];
        for branch in &spec.branches[1..] {
            let laws = branch.laws.clone().unwrap_or_else(|| spec.base_laws.clone());
            let bridge = make_bridge(&branch.name)?;
            let uid = sim.fork_universe(root_id, Box::new(laws), bridge)?;
            universe_ids.push((branch.name.clone(), uid));
        }

        // 3. Eventos scriptados por rama (ids frescos del loop).
        for (branch, (_, uid)) in spec.branches.iter().zip(universe_ids.iter()) {
            for ev in &branch.scripted_events {
                sim.schedule_event(*uid, ev.at, ev.source, ev.target, ev.payload.clone())?;
            }
        }

        // 4. Correr cada universo hasta el horizonte (independientes →
        //    secuencial es determinista).
        for (_, uid) in &universe_ids {
            sim.run_until(*uid, spec.until_time)?;
        }

        // 5. Consolidar reports + diff raíz vs cada rama.
        let mut reports = Vec::with_capacity(universe_ids.len());
        for (_, uid) in &universe_ids {
            reports.push(sim.universe_report(*uid)?);
        }
        let mut diffs = Vec::new();
        for (_, uid) in universe_ids.iter().skip(1) {
            diffs.push(sim.diff_universes(root_id, *uid)?);
        }

        Ok(ScenarioResult {
            scenario_name: spec.name.clone(),
            seed: spec.seed,
            until_time: spec.until_time,
            reports,
            diffs,
        })
    }
}

/// Helper: compara dos reports en texto (para logs/UI futura).
pub fn report_comparison(a: &UniverseReport, b: &UniverseReport) -> String {
    compare_reports(a, b)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bridge::LocalQueueBridge;
    use crate::engine::SimulationLoop;
    use crate::types::{EntityId, Payload};

    fn laws_with(seed: u64, drop: f64, partition: bool) -> UniverseLaws {
        let mut l = UniverseLaws::healthy(seed);
        l.network.drop_probability = drop;
        if partition {
            l.network.partitioned_pairs = vec![(1, 2)];
        }
        l
    }

    fn stub_factory(_: &str) -> Result<Box<dyn SystemBridge>, SimError> {
        Ok(Box::new(LocalQueueBridge::new(Vec::new())))
    }

    fn spec_3_branches() -> ScenarioSpec {
        ScenarioSpec {
            name: "test_multiverse".into(),
            seed: 42,
            start_time: 0,
            until_time: 50,
            base_laws: laws_with(42, 0.0, false),
            initial_blob: Vec::new(),
            branches: vec![
                ScenarioBranch {
                    name: "healthy".into(),
                    laws: None,
                    scripted_events: vec![SimEvent::scripted(
                        0,
                        crate::types::UniverseId(0), // se ignora: schedule usa uid real
                        Some(EntityId(1)),
                        Some(EntityId(2)),
                        Payload::Command {
                            name: "work".into(),
                            data: vec![1, 2, 3],
                        },
                    )],
                },
                ScenarioBranch {
                    name: "partitioned".into(),
                    laws: Some(laws_with(42, 0.0, true)),
                    scripted_events: vec![SimEvent::scripted(
                        0,
                        crate::types::UniverseId(0),
                        Some(EntityId(1)),
                        Some(EntityId(2)),
                        Payload::Command {
                            name: "work".into(),
                            data: vec![1, 2, 3],
                        },
                    )],
                },
                ScenarioBranch {
                    name: "lossy".into(),
                    laws: Some(laws_with(42, 1.0, false)),
                    scripted_events: vec![SimEvent::scripted(
                        0,
                        crate::types::UniverseId(0),
                        Some(EntityId(1)),
                        Some(EntityId(2)),
                        Payload::Command {
                            name: "work".into(),
                            data: vec![1, 2, 3],
                        },
                    )],
                },
            ],
        }
    }

    #[test]
    fn scenario_produces_different_realities() {
        let mut sim = SimulationLoop::new();
        let spec = spec_3_branches();
        let result = ScenarioRunner::run(&mut sim, &spec, &stub_factory).unwrap();

        assert_eq!(result.reports.len(), 3);
        assert_eq!(result.diffs.len(), 2);

        // healthy: entrega todo (comando + ack).
        let healthy = &result.reports[0];
        assert_eq!(healthy.dropped_events, 0);
        assert!(healthy.delivered_events >= 2);

        // partitioned: el comando 1→2 se dropea, el ack (target=source=1... 
        // en realidad ack va target=event.source=Some(1), source=target(2)...
        // el follow-up del drop nunca se genera porque nunca se entregó).
        let part = &result.reports[1];
        assert!(part.dropped_events >= 1);

        // lossy (drop_probability=1.0): todo se dropea.
        let lossy = &result.reports[2];
        assert!(lossy.dropped_events >= 1);
        assert_eq!(lossy.delivered_events, 0);
    }

    #[test]
    fn scenario_is_deterministic() {
        let mut sim1 = SimulationLoop::new();
        let mut sim2 = SimulationLoop::new();
        let spec = spec_3_branches();
        let r1 = ScenarioRunner::run(&mut sim1, &spec, &stub_factory).unwrap();
        let r2 = ScenarioRunner::run(&mut sim2, &spec, &stub_factory).unwrap();
        // ScenarioResult es PartialEq — bit a bit igual.
        assert_eq!(r1, r2);
    }

    #[test]
    fn empty_branches_is_error() {
        let mut sim = SimulationLoop::new();
        let spec = ScenarioSpec {
            name: "empty".into(),
            seed: 1,
            start_time: 0,
            until_time: 10,
            base_laws: laws_with(1, 0.0, false),
            initial_blob: Vec::new(),
            branches: vec![],
        };
        assert!(ScenarioRunner::run(&mut sim, &spec, &stub_factory).is_err());
    }
}
