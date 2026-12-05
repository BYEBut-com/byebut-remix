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
        self.open_items().find(|c| {
            if !paths_overlap(&c.paths, paths) {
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
