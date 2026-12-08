use crate::ids;
use crate::time::now_rfc3339;
use crate::val::{parse_json, strings, to_json, Val};
use crate::Result;
use std::fs::{self, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::Path;

#[derive(Debug, Clone)]
pub struct Commitment {
    pub id: String,
    pub ts: String,
    pub cell: String,
    pub task: Option<String>,
    pub paths: Vec<String>,
    pub units: Vec<String>,
    pub invariants: Vec<String>,
    pub done_when: Vec<String>,
    pub state: CommitState,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CommitState {
    Open,
    Released,
    Broken,
}

impl CommitState {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Open => "open",
            Self::Released => "released",
            Self::Broken => "broken",
        }
    }
    fn parse(s: &str) -> Self {
        match s {
            "released" => Self::Released,
            "broken" => Self::Broken,
            _ => Self::Open,
        }
    }
}

/// TTL de los write-intent leases (ms). Default 3h — por encima del
/// timeout async default del sidecar (2h) para no cortar intents de
/// tasks largas válidas. Override: `BYEBUT_NERVIO_INTENT_TTL_SECS`.
fn intent_ttl_ms() -> i64 {
    static TTL: std::sync::OnceLock<i64> = std::sync::OnceLock::new();
    *TTL.get_or_init(|| {
        std::env::var("BYEBUT_NERVIO_INTENT_TTL_SECS")
            .ok()
            .and_then(|v| v.parse::<i64>().ok())
            .map(|s| s.max(60) * 1000)
            .unwrap_or(3 * 3600 * 1000)
    })
}

#[derive(Debug, Clone, Default)]
pub struct CommitmentLedger {
    pub items: Vec<Commitment>,
}

impl Commitment {
    pub fn open(cell: impl Into<String>, paths: Vec<String>) -> Self {
        Self {
            id: ids::new("c"),
            ts: now_rfc3339(),
            cell: cell.into(),
            task: None,
            paths,
            units: vec![],
            invariants: vec![],
            done_when: vec![],
            state: CommitState::Open,
        }
    }

    /// Lease de write-intent creada por el gate (`nervio:write-intent`).
    /// Solo estas expiran por TTL: el resto de commitments abiertos pueden
    /// ser trabajo declarado de larga duración (graph/commit flows).
    pub fn is_write_intent_lease(&self) -> bool {
        self.units.iter().any(|u| u == "nervio:write-intent")
    }

    /// Un lease más viejo que el TTL no puede pertenecer a una task viva
    /// (el timeout async default del sidecar es 2h) — se trata como
    /// expirado para que un intent huérfano (restart, crash, cliente que
    /// nunca reportó) no bloquee writes sobre los mismos paths para
    /// siempre. ts no parseable → no expira (conservador).
    pub fn is_expired(&self, now_ms: i64) -> bool {
        if self.state != CommitState::Open || !self.is_write_intent_lease() {
            return false;
        }
        match chrono::DateTime::parse_from_rfc3339(&self.ts) {
            Ok(ts) => now_ms.saturating_sub(ts.timestamp_millis()) > intent_ttl_ms(),
            Err(_) => false,
        }
    }
    fn to_val(&self) -> Val {
        let mut o = Val::obj();
        o.put("id", self.id.as_str().into());
        o.put("ts", self.ts.as_str().into());
        o.put("cell", self.cell.as_str().into());
        o.put("task", crate::val::opt_str(self.task.clone()));
        o.put("paths", strings(&self.paths));
        o.put("units", strings(&self.units));
        o.put("invariants", strings(&self.invariants));
        o.put("done_when", strings(&self.done_when));
        o.put("state", self.state.as_str().into());
        o
    }
    fn from_val(v: &Val) -> Self {
        Self {
            id: v.get("id").and_then(|x| x.as_str()).unwrap_or("").into(),
            ts: v.get("ts").and_then(|x| x.as_str()).unwrap_or("").into(),
            cell: v.get("cell").and_then(|x| x.as_str()).unwrap_or("").into(),
            task: v
                .get("task")
                .and_then(|x| x.as_str())
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string()),
            paths: v.get("paths").map(|x| x.str_vec()).unwrap_or_default(),
            units: v.get("units").map(|x| x.str_vec()).unwrap_or_default(),
            invariants: v.get("invariants").map(|x| x.str_vec()).unwrap_or_default(),
            done_when: v.get("done_when").map(|x| x.str_vec()).unwrap_or_default(),
            state: CommitState::parse(v.get("state").and_then(|x| x.as_str()).unwrap_or("open")),
        }
    }
}

impl CommitmentLedger {
    pub fn load(path: &Path) -> Result<Self> {
        if !path.exists() {
            return Ok(Self::default());
        }
        let f = fs::File::open(path)?;
        let reader = BufReader::new(f);
        let mut items = Vec::new();
        for line in reader.lines() {
            let line = line?;
            if line.trim().is_empty() {
                continue;
            }
            let v = parse_json(&line)?;
            items.push(Commitment::from_val(&v));
        }
        Ok(Self { items })
    }
    pub fn save(&self, path: &Path) -> Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut f = fs::File::create(path)?;
        for c in &self.items {
            let mut line = to_json(&c.to_val());
            line.push('\n');
            f.write_all(line.as_bytes())?;
        }
        Ok(())
    }
    pub fn append_file(path: &Path, c: &Commitment) -> Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut f = OpenOptions::new().create(true).append(true).open(path)?;
        let mut line = to_json(&c.to_val());
        line.push('\n');
        f.write_all(line.as_bytes())?;
        Ok(())
    }
    pub fn open_items(&self) -> impl Iterator<Item = &Commitment> {
        self.items.iter().filter(|c| c.state == CommitState::Open)
    }

    /// Marca Released los leases write-intent expirados. Devuelve cuántos.
    /// Se llama al abrir el System (arranque del sidecar) para sanear
    /// intents huérfanos persistidos en commitments.jsonl.
    pub fn release_expired(&mut self, now_ms: i64) -> usize {
        let mut n = 0;
        for c in &mut self.items {
            if c.is_expired(now_ms) {
                c.state = CommitState::Released;
                n += 1;
            }
        }
        n
    }

    pub fn conflict(&self, cell: &str, paths: &[String]) -> Option<&Commitment> {
        self.open_items()
            .find(|c| c.cell != cell && paths_overlap(&c.paths, paths))
    }

    pub fn write_intent_conflict(
        &self,
        cell: &str,
        task: Option<&str>,
        paths: &[String],
    ) -> Option<&Commitment> {
        let now_ms = crate::time::unix_ms();
        self.open_items().find(|c| {
            if c.is_expired(now_ms) || !paths_overlap(&c.paths, paths) {
                return false;
            }
            if c.units.iter().any(|unit| unit == "nervio:write-intent") {
                return c.task.as_deref() != task;
            }
            c.cell != cell
        })
    }
}

pub fn paths_overlap(a: &[String], b: &[String]) -> bool {
    use crate::config::{normalize_rel, path_owns};
    for x in a {
        for y in b {
            let x = normalize_rel(x);
            let y = normalize_rel(y);
            if path_owns(&x, &y) || path_owns(&y, &x) || x == y {
                return true;
            }
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lease(task: &str, ts: &str) -> Commitment {
        let mut c = Commitment::open("hook:autonomous", vec!["src/x.rs".into()]);
        c.task = Some(task.into());
        c.units.push("nervio:write-intent".into());
        c.ts = ts.into();
        c
    }

    #[test]
    fn expired_write_intent_lease_does_not_conflict() {
        let mut ledger = CommitmentLedger::default();
        // Lease de hace 2 días: no puede pertenecer a una task viva.
        ledger.items.push(lease("dead-task", "2020-01-01T00:00:00Z"));
        // Misma celda, paths solapados, task distinta → sin expiración
        // sería conflicto; con TTL no.
        assert!(ledger
            .write_intent_conflict("hook:autonomous", Some("new-task"), &["src/x.rs".into()])
            .is_none());
        // release_expired lo marca Released.
        assert_eq!(ledger.release_expired(crate::time::unix_ms()), 1);
        assert_eq!(ledger.items[0].state, CommitState::Released);
    }

    #[test]
    fn fresh_write_intent_lease_still_conflicts() {
        let mut ledger = CommitmentLedger::default();
        ledger
            .items
            .push(lease("live-task", &crate::time::now_rfc3339()));
        assert!(ledger
            .write_intent_conflict("hook:autonomous", Some("other-task"), &["src/x.rs".into()])
            .is_some());
        // La misma task no conflictúa consigo misma (retry idempotente).
        assert!(ledger
            .write_intent_conflict("hook:autonomous", Some("live-task"), &["src/x.rs".into()])
            .is_none());
        assert_eq!(ledger.release_expired(crate::time::unix_ms()), 0);
    }

    #[test]
    fn non_lease_commitments_never_expire() {
        let mut c = Commitment::open("web", vec!["server/index.ts".into()]);
        c.ts = "2020-01-01T00:00:00Z".into();
        assert!(!c.is_expired(crate::time::unix_ms()));
    }
}
