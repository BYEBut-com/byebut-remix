//! System — fachada del sistema nervioso sobre `.nervio/` en disco.
//!
//! Une config + body + graph + commitments + kill switch + events.
//! `append_event` es el hot path: persiste el evento en `events.jsonl`,
//! corre la médula determinista (`medulla::tick`, cero LLM), registra las
//! decisiones en `decisions.jsonl`, actualiza vitals y re-renderiza el
//! `handoff.md`. Todo replayable desde disco.

use crate::body::Body;
use crate::commitment::{CommitState, Commitment, CommitmentLedger};
use crate::config::NervioConfig;
use crate::event::{Event, EventKind};
use crate::graph::Graph;
use crate::kill::KillSwitch;
use crate::medulla::{self, TickInput};
use crate::paths::NervioDir;
use crate::reflex::{Decision, Reflex};
use crate::Result;
use std::fs::OpenOptions;
use std::io::{BufRead, BufReader, Write};
use std::path::Path;

/// Tope de eventos cargados en memoria (el JSONL en disco es la verdad).
const MAX_EVENTS_IN_MEMORY: usize = 10_000;

#[derive(Debug, Clone)]
pub struct System {
    pub dir: NervioDir,
    pub config: NervioConfig,
    pub body: Body,
    pub graph: Graph,
    pub commitments: CommitmentLedger,
    pub events: Vec<Event>,
    pub kill_switch: KillSwitch,
}

impl System {
    /// Abre el sistema sobre un `NervioDir` ya descubierto/inicializado.
    /// Pulsa el body (git state, device) una vez al abrir.
    pub fn open(dir: NervioDir) -> Result<Self> {
        let config = NervioConfig::load(&dir.config_path())?;
        let graph = Graph::load(&dir.graph_path())?;
        let mut commitments = CommitmentLedger::load(&dir.commitments_path())?;
        // Saneo de leases huérfanos: intents de tasks que murieron sin
        // reportar (restart/crash) quedan open para siempre y bloquean
        // writes posteriores sobre los mismos paths. El TTL los libera.
        let expired = commitments.release_expired(crate::time::unix_ms());
        if expired > 0 {
            commitments.save(&dir.commitments_path())?;
            tracing::info!(
                "nervio: {} write-intent lease(s) expirados liberados al abrir",
                expired
            );
        }
        let kill_switch = KillSwitch::load(&dir.kill_path())?;
        let events = load_events(&dir.events_path())?;
        let mut body = Body::load(&dir.body_path())?;
        body.pulse(&config, &dir)?;
        Ok(Self {
            dir,
            config,
            body,
            graph,
            commitments,
            events,
            kill_switch,
        })
    }

    /// Persiste un evento y corre el reflejo determinista.
    /// Devuelve las `Decision` que la médula tomó (admit/reject/serialize/...).
    pub fn append_event(&mut self, ev: &Event) -> Result<Vec<Decision>> {
        append_event_line(&self.dir.events_path(), ev)?;
        self.events.push(ev.clone());
        if self.events.len() > MAX_EVENTS_IN_MEMORY {
            let drain = self.events.len() - MAX_EVENTS_IN_MEMORY;
            self.events.drain(..drain);
        }

        let out = medulla::tick(TickInput {
            cfg: &self.config,
            graph: &self.graph,
            commitments: &self.commitments,
            event: ev,
            kill_switch: Some(&self.kill_switch),
        });
        if ev.kind == EventKind::WriteIntent
            && out
                .decisions
                .iter()
                .any(|decision| matches!(decision.reflex, Reflex::Admit { .. }))
        {
            self.reserve_write_intent(ev)?;
        } else if matches!(&ev.kind, EventKind::Implement)
            || matches!(&ev.kind, EventKind::Custom(kind) if kind == "agent:execute")
        {
            self.release_write_intents(ev.task.as_deref())?;
        }
        medulla::append_decisions(&self.dir.decision_log_path(), &out.decisions)?;
        append_decisions_md(&self.dir.decisions_path(), &out.decisions)?;

        // Vitals: último evento + último reflejo + célula activa si aplica.
        self.body.last_event_id = Some(ev.id.clone());
        self.body.last_reflex = out.decisions.first().map(|d| d.reflex.kind().to_string());
        if self.config.cell(&ev.from).is_some() {
            self.body.touch_cell(&ev.from, "active", ev.task.clone());
        }
        self.body.save(&self.dir.body_path())?;

        crate::handoff::write(self)?;
        Ok(out.decisions)
    }

    fn reserve_write_intent(&mut self, ev: &Event) -> Result<()> {
        let Some(task) = ev.task.as_deref() else {
            return Ok(());
        };
        if ev.paths.is_empty()
            || self.commitments.open_items().any(|commitment| {
                commitment.task.as_deref() == Some(task)
                    && commitment.cell == ev.from
                    && commitment.paths == ev.paths
                    && commitment
                        .units
                        .iter()
                        .any(|unit| unit == "nervio:write-intent")
            })
        {
            return Ok(());
        }

        let mut commitment = Commitment::open(&ev.from, ev.paths.clone());
        commitment.task = Some(task.to_string());
        commitment.units.push("nervio:write-intent".to_string());
        self.commitments.items.push(commitment);
        self.commitments.save(&self.dir.commitments_path())
    }

    fn release_write_intents(&mut self, task: Option<&str>) -> Result<()> {
        let Some(task) = task else {
            return Ok(());
        };
        let mut released = false;
        for commitment in &mut self.commitments.items {
            if commitment.state == CommitState::Open
                && commitment.task.as_deref() == Some(task)
                && commitment
                    .units
                    .iter()
                    .any(|unit| unit == "nervio:write-intent")
            {
                commitment.state = CommitState::Released;
                released = true;
            }
        }
        if released {
            self.commitments.save(&self.dir.commitments_path())?;
        }
        Ok(())
    }

    /// Verifica el hash-chain de `.nervio/events.jsonl` (Alloy G1):
    /// recomputa BLAKE3 sobre cada línea chainada. Cubre solo la sección
    /// chainada — líneas legacy previas quedan fuera (genésis propio).
    pub fn verify_events(&self) -> Result<()> {
        crate::event_chain::verify_events(&self.dir.events_path()).map_err(crate::Error)
    }

    /// Re-pulsa vitals y re-renderiza handoff sin evento nuevo.
    pub fn pulse(&mut self) -> Result<()> {
        self.body.pulse(&self.config, &self.dir)?;
        self.body.save(&self.dir.body_path())?;
        crate::handoff::write(self)
    }
}

/// Render legible de decisiones nuevas a `decisions.md` (append-only,
/// igual que el jsonl). Sin esto el .md queda vacío aunque la médula
/// decida — el humano/agente que abre `.nervio/` no ve nada.
fn append_decisions_md(path: &Path, decisions: &[Decision]) -> Result<()> {
    if decisions.is_empty() {
        return Ok(());
    }
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut f = OpenOptions::new().create(true).append(true).open(path)?;
    let md = medulla::render_decisions_md(decisions);
    f.write_all(md.as_bytes())?;
    Ok(())
}

/// Append a `events.jsonl` con hash-chain tamper-evident (Alloy G1):
/// cada línea lleva `chain_seq`/`chain_prev`/`chain_hash` (BLAKE3) sobre
/// el JSON del evento sin esos campos. Líneas legacy sin chain se saltan
/// en verify con genésis propio. `Event` ignora los campos extra al
/// deserializar, así el replay no se rompe.
fn append_event_line(path: &Path, ev: &Event) -> Result<()> {
    let v = serde_json::to_value(ev).map_err(|e| crate::Error(e.to_string()))?;
    crate::event_chain::append_event_entry(path, &v).map_err(crate::Error)
}

fn load_events(path: &Path) -> Result<Vec<Event>> {
    if !path.exists() {
        return Ok(vec![]);
    }
    let f = std::fs::File::open(path)?;
    let reader = BufReader::new(f);
    let mut events = Vec::new();
    for line in reader.lines() {
        let line = line?;
        if line.trim().is_empty() {
            continue;
        }
        // Líneas corruptas se saltean: el log es append-only y no se
        // reescribe hacia atrás; el resto sigue siendo replayable.
        if let Ok(ev) = serde_json::from_str::<Event>(&line) {
            events.push(ev);
        }
    }
    if events.len() > MAX_EVENTS_IN_MEMORY {
        let drain = events.len() - MAX_EVENTS_IN_MEMORY;
        events.drain(..drain);
    }
    Ok(events)
}
