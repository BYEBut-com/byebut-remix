#![cfg(test)]

use crate::commitment::{paths_overlap, CommitState, Commitment, CommitmentLedger};
use crate::config::{path_owns, NervioConfig};
use crate::coupling::{classify, Coupling};
use crate::event::{Event, EventKind};
use crate::graph::{Graph, Node, Status};
use crate::kill::KillSwitch;
use crate::medulla::{tick, TickInput};
use crate::reflex::Reflex;

fn node(id: &str, paths: &[&str], deps: &[&str], indep: bool) -> Node {
    Node {
        id: id.into(),
        title: id.into(),
        status: Status::Open,
        owner: Some("implementer".into()),
        paths: paths.iter().map(|s| s.to_string()).collect(),
        units: vec![],
        depends_on: deps.iter().map(|s| s.to_string()).collect(),
        independent: indep,
        done_when: vec![],
        invariants: vec![],
        note: None,
        updated: None,
    }
}

#[test]
fn path_ownership() {
    assert!(path_owns("src", "src/main.rs"));
    assert!(path_owns(".", "anything"));
    assert!(!path_owns("src", "crates/foo/src/lib.rs"));
}

#[test]
fn overlap_detects_nested() {
    assert!(paths_overlap(&["src/".into()], &["src/main.rs".into()]));
    assert!(!paths_overlap(&["src/a.rs".into()], &["src/b.rs".into()]));
}

#[test]
fn coupled_when_shared_path() {
    let mut g = Graph::default();
    g.upsert(node("T1", &["src/a.rs"], &[], false));
    g.upsert(node("T2", &["src/a.rs"], &[], false));
    let r = classify(&g, &NervioConfig::default());
    assert_eq!(r.coupling, Coupling::Coupled);
}

#[test]
fn independent_when_disjoint() {
    let mut g = Graph::default();
    g.upsert(node("T1", &["src/a.rs"], &[], false));
    g.upsert(node("T2", &["src/b.rs"], &[], false));
    let r = classify(&g, &NervioConfig::default());
    assert_eq!(r.coupling, Coupling::Independent);
}

#[test]
fn write_intent_rejects_unknown_cell() {
    let cfg = NervioConfig::default();
    let ledger = CommitmentLedger::default();
    let ev = Event::new("ghost", EventKind::WriteIntent).with_paths(vec!["src/a.rs".into()]);
    let out = tick(TickInput {
        cfg: &cfg,
        graph: &Graph::default(),
        commitments: &ledger,
        event: &ev,
        kill_switch: None,
    });
    assert!(matches!(out.decisions[0].reflex, Reflex::Reject { .. }));
}

#[test]
fn write_intent_admits_owner() {
    let cfg = NervioConfig::default();
    let ledger = CommitmentLedger::default();
    let ev = Event::new("implementer", EventKind::WriteIntent).with_paths(vec!["src/a.rs".into()]);
    let out = tick(TickInput {
        cfg: &cfg,
        graph: &Graph::default(),
        commitments: &ledger,
        event: &ev,
        kill_switch: None,
    });
    assert!(matches!(out.decisions[0].reflex, Reflex::Admit { .. }));
}

#[test]
fn commitment_conflict_rejects() {
    let cfg = NervioConfig::default();
    let mut ledger = CommitmentLedger::default();
    let mut c = Commitment::open("implementer", vec!["src/a.rs".into()]);
    c.state = CommitState::Open;
    ledger.items.push(c);
    let ev = Event::new("brain", EventKind::WriteIntent).with_paths(vec!["src/a.rs".into()]);
    // brain owns no write paths by default → reject on ownership first
    let out = tick(TickInput {
        cfg: &cfg,
        graph: &Graph::default(),
        commitments: &ledger,
        event: &ev,
        kill_switch: None,
    });
    assert!(matches!(out.decisions[0].reflex, Reflex::Reject { .. }));
}

#[test]
fn active_write_intent_reserves_paths_until_execution_finishes() {
    let root = std::env::temp_dir().join(format!("nervio-write-intent-{}", uuid::Uuid::new_v4()));
    let dir = crate::paths::NervioDir::new(&root);
    dir.ensure_layout().expect("create Nervio layout");
    let config = NervioConfig::default();
    config.save(&dir.config_path()).expect("save config");
    let mut system = crate::System::open(dir.clone()).expect("open Nervio system");

    let path = vec!["src/shared.rs".to_string()];
    let first = Event::new("implementer", EventKind::WriteIntent)
        .with_task("task-a")
        .with_paths(path.clone());
    let first_decisions = system.append_event(&first).expect("admit first intent");
    assert!(matches!(&first_decisions[0].reflex, Reflex::Admit { .. }));

    let competing = Event::new("implementer", EventKind::WriteIntent)
        .with_task("task-b")
        .with_paths(path.clone());
    let competing_decisions = system
        .append_event(&competing)
        .expect("record competing intent");
    assert!(matches!(
        &competing_decisions[0].reflex,
        Reflex::Reject { .. }
    ));

    let finished = Event::new("hook:autonomous", EventKind::Implement)
        .with_task("task-a")
        .with_paths(path.clone());
    let finish_decisions = system
        .append_event(&finished)
        .expect("record implementation");
    assert!(matches!(&finish_decisions[1].reflex, Reflex::Admit { .. }));

    let retry = Event::new("implementer", EventKind::WriteIntent)
        .with_task("task-b")
        .with_paths(path.clone());
    let retry_decisions = system.append_event(&retry).expect("admit retry");
    assert!(matches!(&retry_decisions[0].reflex, Reflex::Admit { .. }));

    let failed_task_intent = Event::new("implementer", EventKind::WriteIntent)
        .with_task("task-c")
        .with_paths(path);
    system
        .append_event(&failed_task_intent)
        .expect("admit failed task intent");
    let failed_task_done = Event::new("hook:autonomous", EventKind::Custom("agent:execute".into()))
        .with_task("task-c");
    system
        .append_event(&failed_task_done)
        .expect("release failed task intent");

    std::fs::remove_dir_all(root).expect("remove temporary Nervio state");
}

// ── Kill switch tests ────────────────────────────────────────────────────────

#[test]
fn kill_switch_default_not_halted() {
    let ks = KillSwitch::default_armed();
    assert!(ks.armed);
    assert!(!ks.tripped);
    assert!(!ks.is_halted());
}

#[test]
fn kill_switch_trip_halts() {
    let mut ks = KillSwitch::default_armed();
    ks.trip("sentry", "critical: classifier triggered");
    assert!(ks.is_halted());
    assert_eq!(ks.tripped_by.as_deref(), Some("sentry"));
}

#[test]
fn kill_switch_halted_blocks_admit() {
    let cfg = NervioConfig::default();
    let ledger = CommitmentLedger::default();
    let mut ks = KillSwitch::default_armed();
    ks.trip("sentry", "critical: test");

    let ev = Event::new("implementer", EventKind::WriteIntent).with_paths(vec!["src/a.rs".into()]);
    let out = tick(TickInput {
        cfg: &cfg,
        graph: &Graph::default(),
        commitments: &ledger,
        event: &ev,
        kill_switch: Some(&ks),
    });
    // Debe ser Escalate, no Admit
    assert!(
        matches!(out.decisions[0].reflex, Reflex::Escalate { .. }),
        "expected Escalate when HALTED, got {:?}",
        out.decisions[0].reflex
    );
}

#[test]
fn kill_switch_reset_requires_confirm() {
    let mut ks = KillSwitch::default_armed();
    ks.trip("sentry", "test");
    let result = ks.reset("human", false); // sin --confirm
    assert!(result.is_err());
    assert!(ks.is_halted()); // sigue halted
}

#[test]
fn kill_switch_reset_implementer_denied() {
    let mut ks = KillSwitch::default_armed();
    ks.trip("sentry", "test");
    let result = ks.reset("implementer", true); // implementer no puede
    assert!(result.is_err());
    assert!(ks.is_halted());
}

#[test]
fn kill_switch_reset_human_confirm_ok() {
    let mut ks = KillSwitch::default_armed();
    ks.trip("sentry", "test");
    ks.reset("human", true).expect("reset should succeed");
    assert!(!ks.is_halted());
    assert!(ks.armed); // sigue armado
}

#[test]
fn kill_switch_disarm_only_human() {
    let mut ks = KillSwitch::default_armed();
    let err = ks.disarm("sentry", true);
    assert!(err.is_err());
    let ok = ks.disarm("human", true);
    assert!(ok.is_ok());
    assert!(!ks.armed);
}

#[test]
fn kill_switch_not_halted_when_disarmed() {
    let mut ks = KillSwitch::default_armed();
    ks.trip("sentry", "test");
    ks.disarm("human", true).unwrap();
    // disarm borra tripped también
    assert!(!ks.is_halted());
}

#[test]
fn kill_switch_json_roundtrip() {
    let mut ks = KillSwitch::default_armed();
    ks.trip("sentry", "classifier: severity=critical");
    let json = ks.to_json();
    let ks2 = KillSwitch::from_json(&json).unwrap();
    assert_eq!(ks2.armed, ks.armed);
    assert_eq!(ks2.tripped, ks.tripped);
    assert_eq!(ks2.tripped_by, ks.tripped_by);
    assert_eq!(ks2.reason, ks.reason);
}
