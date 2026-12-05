use crate::val::{parse_json, to_json_pretty, Val};
use crate::Result;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub struct NervioConfig {
    pub project: Project,
    pub verify: Verify,
    pub cells: BTreeMap<String, CellSpec>,
    pub units: Vec<Unit>,
    pub growth: Growth,
    pub medulla: MedullaCfg,
}

#[derive(Debug, Clone)]
pub struct Project {
    pub name: String,
    pub roots: Vec<String>,
    pub kind: String,
}

#[derive(Debug, Clone, Default)]
pub struct Verify {
    pub commands: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct CellSpec {
    pub role: String,
    pub paths: Vec<String>,
    pub observe: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct Unit {
    pub name: String,
    pub path: String,
}

#[derive(Debug, Clone)]
pub struct Growth {
    pub debt: f64,
    pub ship: f64,
    pub rework: f64,
    pub risk: f64,
}

impl Default for Growth {
    fn default() -> Self {
        Self {
            debt: 1.0,
            ship: 1.0,
            rework: 1.0,
            risk: 1.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct MedullaCfg {
    pub max_parallel: usize,
    pub worktrees: bool,
    pub quorum: u8,
}

impl Default for MedullaCfg {
    fn default() -> Self {
        Self {
            max_parallel: 4,
            worktrees: true,
            quorum: 2,
        }
    }
}

impl Default for NervioConfig {
    fn default() -> Self {
        Self {
            project: Project {
                name: "unnamed".into(),
                roots: vec![".".into()],
                kind: "generic".into(),
            },
            verify: Verify::default(),
            cells: default_cells(),
            units: vec![],
            growth: Growth::default(),
            medulla: MedullaCfg::default(),
        }
    }
}

pub fn default_cells() -> BTreeMap<String, CellSpec> {
    let mut m = BTreeMap::new();
    m.insert(
        "brain".into(),
        CellSpec {
            role: "plan".into(),
            paths: vec![],
            observe: vec![".".into()],
        },
    );
    m.insert(
        "implementer".into(),
        CellSpec {
            role: "write".into(),
            paths: vec![".".into()],
            observe: vec![".".into()],
        },
    );
    m.insert(
        "tester".into(),
        CellSpec {
            role: "verify".into(),
            paths: vec![],
            observe: vec![".".into()],
        },
    );
    m.insert(
        "reviewer".into(),
        CellSpec {
            role: "review".into(),
            paths: vec![],
            observe: vec![".".into()],
        },
    );
    m.insert(
        "growth".into(),
        CellSpec {
            role: "predict".into(),
            paths: vec![".nervio/".into()],
            observe: vec![".".into()],
        },
    );
    m.insert(
        "sentry".into(),
        CellSpec {
            role: "guard".into(),
            paths: vec![],
            observe: vec![".".into()],
        },
    );
    m
}

impl NervioConfig {
    pub fn load(path: &Path) -> Result<Self> {
        if !path.exists() {
            return Ok(Self::default());
        }
        let raw = fs::read_to_string(path)?;
        if raw.trim().is_empty() || raw.trim() == "{}" {
            return Ok(Self::default());
        }
        if path.extension().and_then(|s| s.to_str()) == Some("toml") {
            return Ok(parse_toml_lite(&raw));
        }
        let v = parse_json(&raw)?;
        Ok(from_val(&v))
    }

    pub fn save(&self, path: &Path) -> Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        // Always write JSON next to toml so devices without a toml parser still work.
        let json_path = path.with_extension("json");
        fs::write(&json_path, to_json_pretty(&self.to_val(), 0, true) + "\n")?;
        fs::write(path, self.to_toml())?;
        Ok(())
    }

    pub fn cell(&self, id: &str) -> Option<&CellSpec> {
        self.cells.get(id)
    }

    pub fn unit_for(&self, rel: &str) -> Option<&str> {
        let rel = normalize_rel(rel);
        self.units
            .iter()
            .filter(|u| rel.starts_with(&normalize_rel(&u.path)) || rel == normalize_rel(&u.path))
            .max_by_key(|u| u.path.len())
            .map(|u| u.name.as_str())
    }

    pub fn cell_owns(&self, cell: &str, rel: &str) -> bool {
        let Some(spec) = self.cells.get(cell) else {
            return false;
        };
        let rel = normalize_rel(rel);
        spec.paths.iter().any(|p| path_owns(p, &rel))
    }

    fn to_val(&self) -> Val {
        let mut o = Val::obj();
        let mut p = Val::obj();
        p.put("name", self.project.name.as_str().into());
        p.put("kind", self.project.kind.as_str().into());
        p.put("roots", self.project.roots.clone().into());
        o.put("project", p);
        o
    }

    fn to_toml(&self) -> String {
        let mut s = String::new();
        s.push_str(&format!(
            "[project]\nname = \"{}\"\nkind = \"{}\"\nroots = [\"{}\"]\n\n",
            self.project.name,
            self.project.kind,
            self.project.roots.join("\", \"")
        ));
        s.push_str("[verify]\ncommands = [");
        s.push_str(
            &self
                .verify
                .commands
                .iter()
                .map(|c| format!("\"{c}\""))
                .collect::<Vec<_>>()
                .join(", "),
        );
        s.push_str("]\n\n[medulla]\n");
        s.push_str(&format!(
            "max_parallel = {}\nworktrees = {}\nquorum = {}\n\n",
            self.medulla.max_parallel, self.medulla.worktrees, self.medulla.quorum
        ));
        s.push_str("[growth]\n");
        s.push_str(&format!(
            "debt = {}\nship = {}\nrework = {}\nrisk = {}\n\n",
            self.growth.debt, self.growth.ship, self.growth.rework, self.growth.risk
        ));
        for (id, spec) in &self.cells {
            s.push_str(&format!("[cells.{id}]\nrole = \"{}\"\n", spec.role));
            s.push_str(&format!("paths = [{}]\n", quote_list(&spec.paths)));
            s.push_str(&format!("observe = [{}]\n\n", quote_list(&spec.observe)));
        }
        for u in &self.units {
            s.push_str(&format!(
                "[[units]]\nname = \"{}\"\npath = \"{}\"\n\n",
                u.name, u.path
            ));
        }
        s
    }
}

fn quote_list(xs: &[String]) -> String {
    xs.iter()
        .map(|x| format!("\"{x}\""))
        .collect::<Vec<_>>()
        .join(", ")
}

fn from_val(v: &Val) -> NervioConfig {
    let mut cfg = NervioConfig::default();
    if let Some(p) = v.get("project") {
        if let Some(n) = p.get("name").and_then(|x| x.as_str()) {
            cfg.project.name = n.into();
        }
        if let Some(n) = p.get("kind").and_then(|x| x.as_str()) {
            cfg.project.kind = n.into();
        }
        if let Some(r) = p.get("roots") {
            cfg.project.roots = r.str_vec();
        }
    }
    cfg
}

/// Tiny TOML subset: [section], [section.name], [[array]], key = value
fn parse_toml_lite(raw: &str) -> NervioConfig {
    let mut cfg = NervioConfig::default();
    let mut section = String::new();
    let mut array_item: Option<BTreeMap<String, String>> = None;
    let flush_unit =
        |cfg: &mut NervioConfig, section: &str, item: &Option<BTreeMap<String, String>>| {
            if let Some(it) = item {
                if section == "units" {
                    if let (Some(n), Some(p)) = (it.get("name"), it.get("path")) {
                        cfg.units.push(Unit {
                            name: n.clone(),
                            path: p.clone(),
                        });
                    }
                }
            }
        };
    for line in raw.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if line.starts_with("[[") && line.ends_with("]]") {
            flush_unit(&mut cfg, &section, &array_item);
            section = line.trim_matches(|c| c == '[' || c == ']').to_string();
            array_item = Some(BTreeMap::new());
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            flush_unit(&mut cfg, &section, &array_item);
            array_item = None;
            section = line.trim_matches(|c| c == '[' || c == ']').to_string();
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            let k = k.trim();
            let v = unquote(v.trim());
            if let Some(item) = array_item.as_mut() {
                item.insert(k.to_string(), v);
                continue;
            }
            apply_kv(&mut cfg, &section, k, &v);
        }
    }
    flush_unit(&mut cfg, &section, &array_item);
    cfg
}

fn apply_kv(cfg: &mut NervioConfig, section: &str, k: &str, v: &str) {
    match section {
        "project" => match k {
            "name" => cfg.project.name = v.into(),
            "kind" => cfg.project.kind = v.into(),
            "roots" => cfg.project.roots = parse_list(v),
            _ => {}
        },
        "verify" => {
            if k == "commands" {
                cfg.verify.commands = parse_list(v);
            }
        }
        "medulla" => match k {
            "max_parallel" => {
                if let Ok(n) = v.parse() {
                    cfg.medulla.max_parallel = n;
                }
            }
            "worktrees" => cfg.medulla.worktrees = v == "true",
            "quorum" => {
                if let Ok(n) = v.parse() {
                    cfg.medulla.quorum = n;
                }
            }
            _ => {}
        },
        "growth" => {
            let n = v.parse().unwrap_or(1.0);
            match k {
                "debt" => cfg.growth.debt = n,
                "ship" => cfg.growth.ship = n,
                "rework" => cfg.growth.rework = n,
                "risk" => cfg.growth.risk = n,
                _ => {}
            }
        }
        s if s.starts_with("cells.") => {
            let id = &s["cells.".len()..];
            let spec = cfg.cells.entry(id.to_string()).or_insert(CellSpec {
                role: String::new(),
                paths: vec![],
                observe: vec![],
            });
            match k {
                "role" => spec.role = v.into(),
                "paths" => spec.paths = parse_list(v),
                "observe" => spec.observe = parse_list(v),
                _ => {}
            }
        }
        _ => {}
    }
}

fn parse_list(v: &str) -> Vec<String> {
    let v = v.trim().trim_start_matches('[').trim_end_matches(']');
    if v.trim().is_empty() {
        return vec![];
    }
    v.split(',')
        .map(|x| unquote(x.trim()))
        .filter(|x| !x.is_empty())
        .collect()
}

fn unquote(v: &str) -> String {
    let v = v.trim();
    if v.len() >= 2 && v.starts_with('"') && v.ends_with('"') {
        v[1..v.len() - 1].to_string()
    } else {
        v.to_string()
    }
}

pub fn normalize_rel(p: &str) -> String {
    let p = p.replace('\\', "/");
    let p = p.trim_start_matches("./");
    p.trim_end_matches('/').to_string()
}

pub fn path_owns(prefix: &str, rel: &str) -> bool {
    let prefix = normalize_rel(prefix);
    let rel = normalize_rel(rel);
    if prefix.is_empty() || prefix == "." {
        return true;
    }
    rel == prefix || rel.starts_with(&(prefix + "/"))
}

#[allow(dead_code)]
pub fn roots_paths(cfg: &NervioConfig) -> Vec<PathBuf> {
    cfg.project.roots.iter().map(PathBuf::from).collect()
}
