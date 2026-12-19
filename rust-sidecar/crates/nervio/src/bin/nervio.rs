//! nervio — CLI operativo del sistema nervioso central de ByeBut.
//!
//! Toda mutación pasa por `System::append_event` (o por los gates del crate:
//! `gate_done`, `KillSwitch`, `CommitmentLedger`), así el estado `.nervio/`
//! queda determinista y replayable. Cero LLM: la médula decide.
//!
//! Uso típico por célula/agente:
//!   nervio promise --from cell:x --path rust-sidecar/src/foo.rs --task T1
//!   nervio intent  --from cell:x --path rust-sidecar/src/foo.rs
//!   nervio done    --task T1 --verify-ok
//!   nervio handoff

use nervio::{
    gate_done, ids, CommitState, Commitment, CommitmentLedger, Event, EventKind, NervioConfig,
    NervioDir, Node, Status, System,
};
use std::path::Path;
use std::process::exit;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.is_empty() {
        usage();
        exit(2);
    }
    let cmd = args[0].as_str();
    let rest = &args[1..];
    let result = match cmd {
        "init" => cmd_init(rest),
        "status" => with_system(|sys| {
            println!(
                "{}",
                serde_json::to_string_pretty(&status_json(sys)).unwrap()
            );
            Ok(())
        }),
        "pulse" => with_system(|sys| {
            sys.pulse().map_err(|e| e.to_string())?;
            println!("pulse ok");
            Ok(())
        }),
        "handoff" => with_system(|sys| {
            let md = nervio::handoff::render(sys);
            println!("{md}");
            Ok(())
        }),
        "event" => cmd_event(rest),
        "intent" => cmd_typed(rest, EventKind::WriteIntent),
        "promise" => cmd_promise(rest),
        "release" => cmd_release(rest),
        "commitments" => cmd_commitments(rest),
        "task" => cmd_task(rest),
        "done" => cmd_done(rest),
        "kill" => cmd_kill(rest),
        "events" => cmd_events(rest),
        "verify" => cmd_verify(rest),
        "swarm" => cmd_swarm(rest),
        _ => {
            eprintln!("comando desconocido: {cmd}");
            usage();
            exit(2);
        }
    };
    if let Err(e) = result {
        eprintln!("error: {e}");
        exit(1);
    }
}

fn usage() {
    eprintln!(
        "nervio <cmd>\n\
         \x20 init [--name N] [--project-kind K] [--force]\n\
         \x20 status | pulse | handoff\n\
         \x20 event --from C --type KIND [--path P]... [--unit U]... [--task T] [--note N]\n\
         \x20 intent --from C [--path P]... [--task T] [--unit U]...\n\
         \x20 promise --from C --path P... [--task T] [--unit U]... [--invariant I]... [--done-when W]...\n\
         \x20 release --id cXXX\n\
         \x20 commitments\n\
         \x20 task --title T --owner C [--id ID] [--path P]... [--depends-on ID]... [--status S]\n\
         \x20      [--done-when W]... [--invariant I]... [--note N]\n\
         \x20 done --task ID [--verify-ok | --verify-fail]\n\
         \x20 kill status | trip --by X --reason R | reset --from X --confirm\n\
         \x20 events [--tail N] [--kind K]\n\
         \x20 verify   # corre verify.commands del nervio.toml y emite evento test\n\
         \x20 swarm tick | swarm ack --from AGENT --tick ID | swarm status [--expect a,b,c]"
    );
}

// ── helpers de args ────────────────────────────────────────────────────────

struct Opts {
    flags: Vec<(String, Vec<String>)>,
}

fn parse(args: &[String]) -> Opts {
    let mut flags: Vec<(String, Vec<String>)> = Vec::new();
    let mut i = 0;
    const BOOLS: &[&str] = &["verify-ok", "verify-fail", "confirm", "force"];
    while i < args.len() {
        if let Some(key) = args[i].strip_prefix("--") {
            if BOOLS.contains(&key) {
                flags.push((key.to_string(), vec![]));
            } else if i + 1 < args.len() && !args[i + 1].starts_with("--") {
                flags.push((key.to_string(), vec![args[i + 1].clone()]));
                i += 1;
            } else {
                flags.push((key.to_string(), vec![]));
            }
        }
        i += 1;
    }
    Opts { flags }
}

impl Opts {
    fn get(&self, key: &str) -> Option<&str> {
        self.flags
            .iter()
            .find(|(k, _)| k == key)
            .and_then(|(_, v)| v.first())
            .map(String::as_str)
    }
    fn all(&self, key: &str) -> Vec<String> {
        self.flags
            .iter()
            .filter(|(k, _)| k == key)
            .flat_map(|(_, v)| v.iter().cloned())
            .collect()
    }
    fn has(&self, key: &str) -> bool {
        self.flags.iter().any(|(k, _)| k == key)
    }
    fn positional(&self, args: &[String]) -> Vec<String> {
        args.iter()
            .filter(|a| !a.starts_with("--"))
            .cloned()
            .collect()
    }
}

fn open_system() -> Result<System, String> {
    let dir = NervioDir::discover(".").map_err(|e| e.to_string())?;
    System::open(dir).map_err(|e| e.to_string())
}

fn with_system<F>(f: F) -> Result<(), String>
where
    F: FnOnce(&mut System) -> Result<(), String>,
{
    let mut sys = open_system()?;
    f(&mut sys)
}

// ── comandos ───────────────────────────────────────────────────────────────

fn cmd_init(args: &[String]) -> Result<(), String> {
    let o = parse(args);
    let root = Path::new(".");
    let dir = if o.has("force") {
        // Re-init: ensure_layout no pisa archivos existentes.
        let d = NervioDir::discover(".").unwrap_or_else(|_| NervioDir::new("."));
        d.ensure_layout().map_err(|e| e.to_string())?;
        d
    } else {
        let opts = nervio::InitOpts {
            name: o.get("name").unwrap_or("byebut-remix").to_string(),
            kind: o.get("project-kind").unwrap_or("rust-monorepo").to_string(),
            force: false,
        };
        nervio::init_at(root, opts).map_err(|e| e.to_string())?
    };
    // Aplicar overrides de config si se pidieron.
    if o.get("name").is_some() || o.get("project-kind").is_some() {
        let cfg_path = dir.config_path();
        let mut cfg = NervioConfig::load(&cfg_path).map_err(|e| e.to_string())?;
        if let Some(n) = o.get("name") {
            cfg.project.name = n.to_string();
        }
        if let Some(k) = o.get("project-kind") {
            cfg.project.kind = k.to_string();
        }
        cfg.save(&cfg_path).map_err(|e| e.to_string())?;
    }
    println!("nervio inicializado en {}", dir.root.display());
    Ok(())
}

fn status_json(sys: &System) -> serde_json::Value {
    let open_tasks = sys.graph.open_nodes().len();
    let open_commitments = sys.commitments.open_items().count();
    let last = sys.events.last();
    serde_json::json!({
        "root": sys.dir.root.display().to_string(),
        "project": sys.config.project.name,
        "kind": sys.config.project.kind,
        "cells": sys.config.cells.keys().collect::<Vec<_>>(),
        "units": sys.config.units.len(),
        "events": sys.events.len(),
        "open_tasks": open_tasks,
        "open_commitments": open_commitments,
        "last_event": last.map(|e| serde_json::json!({"id": e.id, "ts": e.ts, "from": e.from, "kind": e.kind.as_str()})),
        "last_reflex": sys.body.last_reflex,
        "kill_halted": sys.kill_switch.is_halted(),
    })
}

fn cmd_event(args: &[String]) -> Result<(), String> {
    let o = parse(args);
    let from = o.get("from").ok_or("--from requerido")?;
    let kind_str = o.get("type").or_else(|| o.get("kind")).unwrap_or("adjust");
    let kind = parse_kind(kind_str);
    let mut ev = Event::new(from, kind)
        .with_paths(o.all("path"))
        .with_units(o.all("unit"));
    if let Some(t) = o.get("task") {
        ev = ev.with_task(t);
    }
    if let Some(n) = o.get("note") {
        ev = ev.with_note(n);
    }
    with_system(|sys| {
        let decisions = sys.append_event(&ev).map_err(|e| e.to_string())?;
        print_decisions(&decisions);
        println!("evento {} emitido ({})", ev.id, ev.kind.as_str());
        Ok(())
    })
}

fn cmd_typed(args: &[String], kind: EventKind) -> Result<(), String> {
    // intent = WriteIntent; reutiliza flags de event pero fuerza el kind.
    let mut a = args.to_vec();
    // inyectar --type si no está
    if !a.iter().any(|x| x == "--type" || x == "--kind") {
        a.push("--type".into());
        a.push(kind.as_str().into());
    }
    let o = parse(&a);
    let from = o.get("from").ok_or("--from requerido")?;
    let mut ev = Event::new(from, kind)
        .with_paths(o.all("path"))
        .with_units(o.all("unit"));
    if let Some(t) = o.get("task") {
        ev = ev.with_task(t);
    }
    if let Some(n) = o.get("note") {
        ev = ev.with_note(n);
    }
    with_system(|sys| {
        let decisions = sys.append_event(&ev).map_err(|e| e.to_string())?;
        print_decisions(&decisions);
        println!("intención registrada: {}", ev.id);
        Ok(())
    })
}

fn cmd_promise(args: &[String]) -> Result<(), String> {
    let o = parse(args);
    let from = o.get("from").ok_or("--from requerido")?;
    let paths = o.all("path");
    if paths.is_empty() {
        return Err("promise requiere al menos un --path".into());
    }
    let mut c = Commitment::open(from, paths.clone());
    c.task = o.get("task").map(|s| s.to_string());
    c.units = o.all("unit");
    c.invariants = o.all("invariant");
    c.done_when = o.all("done-when");
    let cid = c.id.clone();
    with_system(|sys| {
        // Gate: la médula decide si el commitment pisa a otro open.
        let conflict = sys
            .commitments
            .conflict(from, &paths)
            .map(|c| (c.id.clone(), c.cell.clone()));
        if let Some((conflict_id, conflict_cell)) = conflict {
            let ev = Event::new(from, EventKind::Custom("nervio:conflict".into()))
                .with_paths(paths.clone())
                .with_note(format!(
                    "commitment {cid} de {from} solapa con {conflict_id}"
                ));
            sys.append_event(&ev).map_err(|e| e.to_string())?;
            println!(
                "CONFLICTO: {conflict_cell} ya tiene open sobre paths solapados (commitment {conflict_id})"
            );
            // No bloqueamos: el commitment queda open pero el evento quedó
            // registrado y la decisión de la médula en decisions.jsonl.
        }
        sys.commitments.items.push(c);
        CommitmentLedger::save(&sys.commitments, &sys.dir.commitments_path())
            .map_err(|e| e.to_string())?;
        let ev = Event::new(from, EventKind::Commit)
            .with_paths(paths)
            .with_task(cid.clone())
            .with_note("promise");
        let decisions = sys.append_event(&ev).map_err(|e| e.to_string())?;
        print_decisions(&decisions);
        println!("promise {cid} abierto para {from}");
        Ok(())
    })
}

fn cmd_release(args: &[String]) -> Result<(), String> {
    let o = parse(args);
    let id = o.get("id").ok_or("--id requerido")?;
    with_system(|sys| {
        // Recolectar primero (los eventos se emiten después de mutar el
        // ledger para no tener dos borrows de `sys` vivos a la vez).
        let to_release: Vec<(String, String, Vec<String>)> = sys
            .commitments
            .items
            .iter()
            .filter(|c| c.id.starts_with(id) && c.state == CommitState::Open)
            .map(|c| (c.id.clone(), c.cell.clone(), c.paths.clone()))
            .collect();
        if to_release.is_empty() {
            return Err(format!("no hay commitment open que matchee '{id}'"));
        }
        for (cid, cell, paths) in &to_release {
            if let Some(c) = sys.commitments.items.iter_mut().find(|c| &c.id == cid) {
                c.state = CommitState::Released;
            }
            let ev = Event::new(cell.as_str(), EventKind::Commit)
                .with_paths(paths.clone())
                .with_task(cid.clone())
                .with_note("release");
            sys.append_event(&ev).map_err(|e| e.to_string())?;
        }
        CommitmentLedger::save(&sys.commitments, &sys.dir.commitments_path())
            .map_err(|e| e.to_string())?;
        println!("commitment {id} liberado ({} items)", to_release.len());
        Ok(())
    })
}

fn cmd_commitments(_args: &[String]) -> Result<(), String> {
    with_system(|sys| {
        let items: Vec<serde_json::Value> = sys
            .commitments
            .items
            .iter()
            .map(|c| {
                serde_json::json!({
                    "id": c.id, "cell": c.cell, "task": c.task,
                    "paths": c.paths, "units": c.units,
                    "state": match c.state { CommitState::Open => "open", CommitState::Released => "released", CommitState::Broken => "broken" },
                })
            })
            .collect();
        println!("{}", serde_json::to_string_pretty(&items).unwrap());
        Ok(())
    })
}

fn cmd_task(args: &[String]) -> Result<(), String> {
    let o = parse(args);
    let title = o.get("title").ok_or("--title requerido")?;
    let owner = o.get("owner").ok_or("--owner requerido")?;
    let id = o
        .get("id")
        .map(|s| s.to_string())
        .unwrap_or_else(|| ids::new("T"));
    let status = o.get("status").map(Status::parse).unwrap_or(Status::Open);
    let node = Node {
        id: id.clone(),
        title: title.to_string(),
        status,
        owner: Some(owner.to_string()),
        paths: o.all("path"),
        units: o.all("unit"),
        depends_on: o.all("depends-on"),
        independent: status == Status::Open,
        done_when: o.all("done-when"),
        invariants: o.all("invariant"),
        note: o.get("note").map(|s| s.to_string()),
        updated: Some(nervio::time::now_rfc3339()),
    };
    with_system(|sys| {
        sys.graph.upsert(node);
        sys.graph
            .save(&sys.dir.graph_path())
            .map_err(|e| e.to_string())?;
        println!("task {id} registrada");
        Ok(())
    })
}

fn cmd_done(args: &[String]) -> Result<(), String> {
    let o = parse(args);
    let task = o.get("task").ok_or("--task requerido")?;
    let verify_ok = o.has("verify-ok") || !o.has("verify-fail");
    with_system(|sys| {
        let reflex = gate_done(&mut sys.graph, task, verify_ok);
        sys.graph
            .save(&sys.dir.graph_path())
            .map_err(|e| e.to_string())?;
        let kind = if verify_ok {
            EventKind::CellDone
        } else {
            EventKind::Test
        };
        let note = match &reflex {
            nervio::Reflex::Reject { reason } => format!("reject: {reason}"),
            nervio::Reflex::Hold { why } => format!("hold: {why}"),
            _ => format!("reflex: {}", reflex.kind()),
        };
        let ev = Event::new("hook:cli", kind).with_task(task).with_note(note);
        let decisions = sys.append_event(&ev).map_err(|e| e.to_string())?;
        print_decisions(&decisions);
        println!("done gate para {task}: verify_ok={verify_ok}");
        Ok(())
    })
}

fn cmd_kill(args: &[String]) -> Result<(), String> {
    let o = parse(args);
    let positional = o.positional(args);
    // El primer posicional es el subcomando (status|trip|reset|arm).
    let sub = positional.first().map(String::as_str).unwrap_or("");
    with_system(|sys| {
        match sub {
            "status" => println!("{}", sys.kill_switch.status_line()),
            "trip" => {
                let by = o.get("by").unwrap_or("cli");
                let reason = o.get("reason").unwrap_or("manual");
                let tripped = sys.kill_switch.trip(by, reason);
                sys.kill_switch
                    .save(&sys.dir.kill_path())
                    .map_err(|e| e.to_string())?;
                println!(
                    "kill trip={} ({by}: {reason})",
                    if tripped { "activado" } else { "ya estaba" }
                );
            }
            "reset" | "disarm" => {
                let by = o.get("from").or_else(|| o.get("by")).unwrap_or("cli");
                let confirm = o.has("confirm");
                sys.kill_switch
                    .reset(by, confirm)
                    .map_err(|e| e.to_string())?;
                sys.kill_switch
                    .save(&sys.dir.kill_path())
                    .map_err(|e| e.to_string())?;
                println!("kill reset por {by}");
            }
            "arm" => {
                let by = o.get("by").unwrap_or("cli");
                sys.kill_switch.arm(by);
                sys.kill_switch
                    .save(&sys.dir.kill_path())
                    .map_err(|e| e.to_string())?;
                println!("kill armado por {by}");
            }
            _ => return Err("kill <status|trip|reset|arm>".into()),
        }
        Ok(())
    })
}

fn cmd_events(args: &[String]) -> Result<(), String> {
    let o = parse(args);
    let tail = o
        .get("tail")
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or(20);
    let kind_filter = o.get("kind");
    with_system(|sys| {
        let events: Vec<serde_json::Value> = sys
            .events
            .iter()
            .filter(|e| kind_filter.map(|k| e.kind.as_str() == k).unwrap_or(true))
            .rev()
            .take(tail)
            .map(|e| {
                serde_json::json!({
                    "ts": e.ts, "from": e.from, "kind": e.kind.as_str(),
                    "task": e.task, "paths": e.paths, "note": e.note,
                })
            })
            .collect();
        println!("{}", serde_json::to_string_pretty(&events).unwrap());
        Ok(())
    })
}

fn cmd_verify(_args: &[String]) -> Result<(), String> {
    with_system(|sys| {
        if sys.config.verify.commands.is_empty() {
            println!("sin verify.commands en nervio.toml — nada que correr");
            return Ok(());
        }
        let mut all_ok = true;
        let mut results = Vec::new();
        for cmd in &sys.config.verify.commands {
            let out = if cfg!(windows) {
                std::process::Command::new("cmd")
                    .arg("/C")
                    .arg(cmd)
                    .current_dir(&sys.dir.root)
                    .output()
            } else {
                std::process::Command::new("sh")
                    .arg("-c")
                    .arg(cmd)
                    .current_dir(&sys.dir.root)
                    .output()
            };
            let (ok, detail) = match out {
                Ok(o) => (
                    o.status.success(),
                    String::from_utf8_lossy(&o.stdout)
                        .chars()
                        .take(400)
                        .collect::<String>(),
                ),
                Err(e) => (false, format!("spawn error: {e}")),
            };
            all_ok &= ok;
            results.push(serde_json::json!({"cmd": cmd, "ok": ok, "out": detail}));
        }
        let ev = Event::new("hook:verify", EventKind::Test)
            .with_note(format!("verify {}", if all_ok { "PASS" } else { "FAIL" }));
        let decisions = sys.append_event(&ev).map_err(|e| e.to_string())?;
        print_decisions(&decisions);
        println!("{}", serde_json::to_string_pretty(&results).unwrap());
        if !all_ok {
            exit(1);
        }
        Ok(())
    })
}

/// `nervio swarm tick|ack|status` — batido sincronizado del enjambre
/// (spec Arita Fase 2). tick publica Custom("swarm:tick"), cada agente
/// responde Custom("swarm:ack"); status reporta skew_ms por agente.
fn cmd_swarm(args: &[String]) -> Result<(), String> {
    let o = parse(args);
    let positional = o.positional(args);
    let sub = positional.first().map(String::as_str).unwrap_or("");
    match sub {
        "tick" => with_system(|sys| {
            let tick = nervio::swarm_tick::emit_tick(sys).map_err(|e| e.to_string())?;
            println!("{}", serde_json::to_string_pretty(&tick).unwrap());
            Ok(())
        }),
        "ack" => {
            let from = o.get("from").ok_or("--from requerido")?;
            let tick_id = o.get("tick").ok_or("--tick requerido")?;
            with_system(|sys| {
                let ack = nervio::swarm_tick::record_ack(sys, from, tick_id)
                    .map_err(|e| e.to_string())?;
                println!("{}", serde_json::to_string_pretty(&ack).unwrap());
                Ok(())
            })
        }
        "status" => {
            let expected: Vec<String> = o
                .get("expect")
                .map(|s| s.split(',').map(|x| x.trim().to_string()).filter(|x| !x.is_empty()).collect())
                .unwrap_or_default();
            with_system(|sys| {
                match nervio::swarm_tick::status(sys, &expected).map_err(|e| e.to_string())? {
                    Some(s) => println!("{}", serde_json::to_string_pretty(&s).unwrap()),
                    None => println!("{{\"tick\": null}}"),
                }
                Ok(())
            })
        }
        _ => Err("swarm <tick|ack|status>".into()),
    }
}

fn parse_kind(s: &str) -> EventKind {
    match s {
        "boot" => EventKind::Boot,
        "write_intent" | "intent" => EventKind::WriteIntent,
        "implement" => EventKind::Implement,
        "adjust" => EventKind::Adjust,
        "cell_done" | "done" => EventKind::CellDone,
        "commit" => EventKind::Commit,
        "test" => EventKind::Test,
        "cell_ask" | "ask" => EventKind::CellAsk,
        "override" => EventKind::Override,
        "growth" => EventKind::Growth,
        "pulse" => EventKind::Pulse,
        other if other.starts_with("custom:") => EventKind::Custom(other[7..].to_string()),
        other => EventKind::Custom(other.to_string()),
    }
}

fn print_decisions(decisions: &[nervio::Decision]) {
    for d in decisions {
        println!("  decision: {} — {}", d.reflex.kind(), d.reasons.join("; "));
    }
}
