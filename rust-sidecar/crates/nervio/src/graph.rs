//! Grafo de tareas del sistema nervioso
//!
//! Representa la red neuronal de tareas pendientes y sus conexiones.
//! Persistido en `.nervio/graph.json` vía `val` (JSON determinista, sin serde).

use crate::val::{opt_str, parse_json, strings, to_json_pretty, Val};
use crate::Result;
use std::fs;
use std::path::Path;

/// Estado de una neurona/tarea en el sistema nervioso
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Status {
    Open,
    Claimed,
    Doing,
    Blocked,
    Review,
    Done,
    Cancelled,
}

impl Status {
    pub fn as_str(&self) -> &'static str {
        match self {
            Status::Open => "open",
            Status::Claimed => "claimed",
            Status::Doing => "doing",
            Status::Blocked => "blocked",
            Status::Review => "review",
            Status::Done => "done",
            Status::Cancelled => "cancelled",
        }
    }
    pub fn parse(s: &str) -> Self {
        match s {
            "claimed" => Status::Claimed,
            "doing" => Status::Doing,
            "blocked" => Status::Blocked,
            "review" => Status::Review,
            "done" => Status::Done,
            "cancelled" => Status::Cancelled,
            _ => Status::Open,
        }
    }
    /// Estados terminales: la tarea ya no consume trabajo vivo.
    pub fn is_terminal(&self) -> bool {
        matches!(self, Status::Done | Status::Cancelled)
    }
}

/// Nodo individual en el grafo neuronal (representa una tarea)
#[derive(Debug, Clone)]
pub struct Node {
    pub id: String,
    pub title: String,
    pub status: Status,
    pub owner: Option<String>,
    pub paths: Vec<String>,
    pub units: Vec<String>,
    pub depends_on: Vec<String>,
    pub independent: bool,
    pub done_when: Vec<String>,
    pub invariants: Vec<String>,
    pub note: Option<String>,
    pub updated: Option<String>,
}

/// Grafo del sistema nervioso (red neuronal de tareas)
#[derive(Debug, Clone, Default)]
pub struct Graph {
    pub nodes: Vec<Node>,
}

impl Graph {
    pub fn new() -> Self {
        Self { nodes: vec![] }
    }

    /// Inserta o reemplaza un nodo por `id` (orden estable por inserción).
    pub fn upsert(&mut self, node: Node) {
        if let Some(existing) = self.nodes.iter_mut().find(|n| n.id == node.id) {
            *existing = node;
        } else {
            self.nodes.push(node);
        }
    }

    pub fn get(&self, id: &str) -> Option<&Node> {
        self.nodes.iter().find(|n| n.id == id)
    }

    pub fn get_mut(&mut self, id: &str) -> Option<&mut Node> {
        self.nodes.iter_mut().find(|n| n.id == id)
    }

    /// Trabajo vivo: todo lo que no está Done ni Cancelled.
    pub fn open_nodes(&self) -> Vec<&Node> {
        self.nodes
            .iter()
            .filter(|n| !n.status.is_terminal())
            .collect()
    }

    pub fn load(path: &Path) -> Result<Self> {
        if !path.exists() {
            return Ok(Self::new());
        }
        let raw = fs::read_to_string(path)?;
        if raw.trim().is_empty() || raw.trim() == "{}" {
            return Ok(Self::new());
        }
        let v = parse_json(&raw)?;
        Ok(Self::from_val(&v))
    }

    pub fn save(&self, path: &Path) -> Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::write(path, to_json_pretty(&self.to_val(), 0, true) + "\n")?;
        Ok(())
    }

    fn to_val(&self) -> Val {
        let mut o = Val::obj();
        let arr: Vec<Val> = self.nodes.iter().map(Node::to_val).collect();
        o.put("nodes", Val::Arr(arr));
        o
    }

    fn from_val(v: &Val) -> Self {
        let mut g = Graph::new();
        if let Some(arr) = v.get("nodes").and_then(|x| x.as_arr()) {
            for n in arr {
                g.nodes.push(Node::from_val(n));
            }
        }
        g
    }
}

impl Node {
    fn to_val(&self) -> Val {
        let mut o = Val::obj();
        o.put("id", self.id.as_str().into());
        o.put("title", self.title.as_str().into());
        o.put("status", self.status.as_str().into());
        o.put("owner", opt_str(self.owner.clone()));
        o.put("paths", strings(&self.paths));
        o.put("units", strings(&self.units));
        o.put("depends_on", strings(&self.depends_on));
        o.put("independent", self.independent.into());
        o.put("done_when", strings(&self.done_when));
        o.put("invariants", strings(&self.invariants));
        o.put("note", opt_str(self.note.clone()));
        o.put("updated", opt_str(self.updated.clone()));
        o
    }

    fn from_val(v: &Val) -> Self {
        let get_str = |k: &str| {
            v.get(k)
                .and_then(|x| x.as_str())
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string())
        };
        let get_list = |k: &str| v.get(k).map(|x| x.str_vec()).unwrap_or_default();
        Node {
            id: get_str("id").unwrap_or_default(),
            title: get_str("title").unwrap_or_default(),
            status: Status::parse(v.get("status").and_then(|x| x.as_str()).unwrap_or("open")),
            owner: get_str("owner"),
            paths: get_list("paths"),
            units: get_list("units"),
            depends_on: get_list("depends_on"),
            independent: v
                .get("independent")
                .and_then(|x| x.as_bool())
                .unwrap_or(false),
            done_when: get_list("done_when"),
            invariants: get_list("invariants"),
            note: get_str("note"),
            updated: get_str("updated"),
        }
    }
}
