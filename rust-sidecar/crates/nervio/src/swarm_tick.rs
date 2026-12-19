//! Swarm tick — batido sincronizado del enjambre con ack por agente.
//!
//! Diseño (spec Arita Fase 2, docs/ARITA_SPEC.md):
//!   - `emit_tick` publica `Custom("swarm:tick")` con `{tick_id, seq, ts_ms}`
//!     en el note JSON. El evento pasa por `System::append_event`, así queda
//!     en el hash-chain de events.jsonl y la médula lo rutea como cualquier
//!     Custom (sin decisiones especiales — el tick no altera estado).
//!   - Cada agente responde con `Custom("swarm:ack")` `{tick_id, agent, ts_ms}`.
//!   - `status` escanea los eventos y reporta por agente: ack_ts, skew_ms
//!     (ack - tick) y los ticks sin ack completo.
//!
//! El skew es la métrica del "bailado sincronizado" del benchmark de robots:
//! si 110 agentes bailan juntos, lo que importa es la dispersión temporal,
//! no el promedio. Acá se mide en ms contra el reloj del tick.

use crate::event::{Event, EventKind};
use crate::system::System;
use crate::time::unix_ms;
use crate::Result;
use serde::{Deserialize, Serialize};

pub const TICK_KIND: &str = "swarm:tick";
pub const ACK_KIND: &str = "swarm:ack";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TickPayload {
    pub tick_id: String,
    pub seq: u64,
    pub ts_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AckPayload {
    pub tick_id: String,
    pub ts_ms: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct AgentAck {
    pub agent: String,
    pub ack_ts_ms: i64,
    pub skew_ms: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct SwarmStatus {
    pub tick_id: String,
    pub seq: u64,
    pub tick_ts_ms: i64,
    pub acks: Vec<AgentAck>,
    /// skew_ms = ack_ts_ms - tick_ts_ms por agente, ordenado por agente.
    /// min/max/spread dan la dispersión real del batido.
    pub skew_min_ms: Option<i64>,
    pub skew_max_ms: Option<i64>,
    pub skew_spread_ms: Option<i64>,
    pub missing: Vec<String>,
}

fn parse_payload<T: for<'de> Deserialize<'de>>(note: &Option<String>) -> Option<T> {
    let raw = note.as_deref()?;
    serde_json::from_str(raw).ok()
}

/// Emite un nuevo tick swarm. seq = cantidad de ticks previos + 1.
pub fn emit_tick(sys: &mut System) -> Result<TickPayload> {
    let seq = sys
        .events
        .iter()
        .filter(|e| matches!(&e.kind, EventKind::Custom(k) if k == TICK_KIND))
        .count() as u64
        + 1;
    let payload = TickPayload {
        tick_id: format!("tick-{seq:04}-{}", unix_ms()),
        seq,
        ts_ms: unix_ms(),
    };
    let note = serde_json::to_string(&payload).map_err(|e| crate::Error(e.to_string()))?;
    let ev = Event::new("nervio", EventKind::Custom(TICK_KIND.to_string())).with_note(note);
    sys.append_event(&ev)?;
    Ok(payload)
}

/// Registra el ack de un agente contra un tick_id dado.
/// Devuelve error si el tick no existe en la historia de eventos.
pub fn record_ack(sys: &mut System, agent: &str, tick_id: &str) -> Result<AckPayload> {
    let tick_exists = sys.events.iter().any(|e| {
        matches!(&e.kind, EventKind::Custom(k) if k == TICK_KIND)
            && parse_payload::<TickPayload>(&e.note)
                .map(|p| p.tick_id == tick_id)
                .unwrap_or(false)
    });
    if !tick_exists {
        return Err(crate::Error(format!("tick desconocido: {tick_id}")));
    }
    let payload = AckPayload {
        tick_id: tick_id.to_string(),
        ts_ms: unix_ms(),
    };
    let note = serde_json::to_string(&payload).map_err(|e| crate::Error(e.to_string()))?;
    let ev = Event::new(agent, EventKind::Custom(ACK_KIND.to_string())).with_note(note);
    sys.append_event(&ev)?;
    Ok(payload)
}

/// Estado del último tick: acks recibidos, skew por agente, faltantes.
/// `expected` = agentes que deberían haber ackado (opcional; si se pasa,
/// `missing` lista los que no respondieron).
pub fn status(sys: &System, expected: &[String]) -> Result<Option<SwarmStatus>> {
    // Último tick emitido.
    let mut latest: Option<(String, TickPayload)> = None;
    for e in &sys.events {
        if matches!(&e.kind, EventKind::Custom(k) if k == TICK_KIND) {
            if let Some(p) = parse_payload::<TickPayload>(&e.note) {
                latest = Some((e.id.clone(), p));
            }
        }
    }
    let Some((_, tick)) = latest else {
        return Ok(None);
    };

    let mut acks: Vec<AgentAck> = Vec::new();
    for e in &sys.events {
        if !matches!(&e.kind, EventKind::Custom(k) if k == ACK_KIND) {
            continue;
        }
        let Some(p) = parse_payload::<AckPayload>(&e.note) else {
            continue;
        };
        if p.tick_id != tick.tick_id {
            continue;
        }
        acks.push(AgentAck {
            agent: e.from.clone(),
            ack_ts_ms: p.ts_ms,
            skew_ms: p.ts_ms - tick.ts_ms,
        });
    }
    acks.sort_by(|a, b| a.agent.cmp(&b.agent));

    let (mut min, mut max) = (None::<i64>, None::<i64>);
    for a in &acks {
        min = Some(min.map_or(a.skew_ms, |m: i64| m.min(a.skew_ms)));
        max = Some(max.map_or(a.skew_ms, |m: i64| m.max(a.skew_ms)));
    }
    let answered: std::collections::HashSet<&str> =
        acks.iter().map(|a| a.agent.as_str()).collect();
    let missing = expected
        .iter()
        .filter(|a| !answered.contains(a.as_str()))
        .cloned()
        .collect();

    Ok(Some(SwarmStatus {
        tick_id: tick.tick_id,
        seq: tick.seq,
        tick_ts_ms: tick.ts_ms,
        skew_min_ms: min,
        skew_max_ms: max,
        skew_spread_ms: match (min, max) {
            (Some(lo), Some(hi)) => Some(hi - lo),
            _ => None,
        },
        acks,
        missing,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{init_at, InitOpts, NervioDir};
    use std::fs;
    use std::path::PathBuf;

    fn temp_system() -> (PathBuf, System) {
        let root = std::env::temp_dir().join(format!("nervio-swarm-tick-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&root).unwrap();
        let dir = init_at(
            &root,
            InitOpts {
                name: "swarm-test".into(),
                kind: "test".into(),
                force: false,
            },
        )
        .unwrap();
        let sys = System::open(NervioDir::new(&root)).unwrap();
        let _ = dir;
        (root, sys)
    }

    #[test]
    fn tick_ack_skew() {
        let (_root, mut sys) = temp_system();
        let t1 = emit_tick(&mut sys).unwrap();
        assert_eq!(t1.seq, 1);
        std::thread::sleep(std::time::Duration::from_millis(5));
        record_ack(&mut sys, "agent:a", &t1.tick_id).unwrap();
        let s = status(&sys, &["agent:a".into(), "agent:b".into()])
            .unwrap()
            .unwrap();
        assert_eq!(s.acks.len(), 1);
        assert_eq!(s.acks[0].agent, "agent:a");
        assert!(s.acks[0].skew_ms >= 5);
        assert_eq!(s.missing, vec!["agent:b".to_string()]);
        assert_eq!(s.skew_spread_ms, Some(0));

        // Segundo tick: seq incrementa, acks del tick viejo no cuentan.
        let t2 = emit_tick(&mut sys).unwrap();
        assert_eq!(t2.seq, 2);
        let s2 = status(&sys, &[]).unwrap().unwrap();
        assert_eq!(s2.tick_id, t2.tick_id);
        assert!(s2.acks.is_empty());

        // Ack a tick inexistente → error.
        assert!(record_ack(&mut sys, "agent:a", "tick-9999").is_err());
    }
}
