use crate::config::NervioConfig;
use crate::paths::NervioDir;
use crate::time::now_rfc3339;
use crate::val::{opt_str, parse_json, to_json_pretty, Val};
use crate::Result;
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use std::process::Command;

#[derive(Debug, Clone)]
pub struct Body {
    pub ts: String,
    pub project: String,
    pub kind: String,
    pub revision: Option<String>,
    pub branch: Option<String>,
    pub dirty: bool,
    pub cells: BTreeMap<String, CellVital>,
    pub last_event_id: Option<String>,
    pub last_reflex: Option<String>,
    pub notes: Vec<String>,
    pub device: DeviceVital,
}

#[derive(Debug, Clone, Default)]
pub struct CellVital {
    pub status: String,
    pub last_seen: Option<String>,
    pub task: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct DeviceVital {
    pub hostname: Option<String>,
    pub os: Option<String>,
    pub arch: Option<String>,
}

impl Default for Body {
    fn default() -> Self {
        Self {
            ts: now_rfc3339(),
            project: "unnamed".into(),
            kind: "generic".into(),
            revision: None,
            branch: None,
            dirty: false,
            cells: BTreeMap::new(),
            last_event_id: None,
            last_reflex: None,
            notes: vec![],
            device: DeviceVital::default(),
        }
    }
}

impl Body {
    pub fn load(path: &Path) -> Result<Self> {
        if !path.exists() {
            return Ok(Self::default());
        }
        let raw = fs::read_to_string(path)?;
        if raw.trim().is_empty() || raw.trim() == "{}" {
            return Ok(Self::default());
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
    pub fn pulse(&mut self, cfg: &NervioConfig, dir: &NervioDir) -> Result<()> {
        self.ts = now_rfc3339();
        self.project = cfg.project.name.clone();
        self.kind = cfg.project.kind.clone();
        self.device = DeviceVital {
            hostname: hostname(),
            os: Some(std::env::consts::OS.into()),
            arch: Some(std::env::consts::ARCH.into()),
        };
        if let Some((rev, branch, dirty)) = git_state(&dir.root) {
            self.revision = Some(rev);
            self.branch = Some(branch);
            self.dirty = dirty;
        }
        for id in cfg.cells.keys() {
            self.cells.entry(id.clone()).or_insert(CellVital {
                status: "idle".into(),
                last_seen: None,
                task: None,
            });
        }
        Ok(())
    }
    pub fn touch_cell(&mut self, id: &str, status: &str, task: Option<String>) {
        let v = self.cells.entry(id.to_string()).or_default();
        v.status = status.into();
        v.last_seen = Some(now_rfc3339());
        v.task = task;
    }
    fn to_val(&self) -> Val {
        let mut o = Val::obj();
        o.put("ts", self.ts.as_str().into());
        o.put("project", self.project.as_str().into());
        o.put("kind", self.kind.as_str().into());
        o.put("revision", opt_str(self.revision.clone()));
        o.put("branch", opt_str(self.branch.clone()));
        o.put("dirty", self.dirty.into());
        o.put("last_event_id", opt_str(self.last_event_id.clone()));
        o.put("last_reflex", opt_str(self.last_reflex.clone()));
        let mut cells = Val::obj();
        for (k, c) in &self.cells {
            let mut cv = Val::obj();
            cv.put("status", c.status.as_str().into());
            cv.put("last_seen", opt_str(c.last_seen.clone()));
            cv.put("task", opt_str(c.task.clone()));
            if let Val::Obj(m) = &mut cells {
                m.insert(k.clone(), cv);
            }
        }
        o.put("cells", cells);
        let mut d = Val::obj();
        d.put("hostname", opt_str(self.device.hostname.clone()));
        d.put("os", opt_str(self.device.os.clone()));
        d.put("arch", opt_str(self.device.arch.clone()));
        o.put("device", d);
        o
    }
    fn from_val(v: &Val) -> Self {
        let mut body = Body::default();
        if let Some(s) = v.get("ts").and_then(|x| x.as_str()) {
            body.ts = s.into();
        }
        if let Some(s) = v.get("project").and_then(|x| x.as_str()) {
            body.project = s.into();
        }
        if let Some(s) = v.get("kind").and_then(|x| x.as_str()) {
            body.kind = s.into();
        }
        body.revision = v
            .get("revision")
            .and_then(|x| x.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());
        body.branch = v
            .get("branch")
            .and_then(|x| x.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());
        body.dirty = v.get("dirty").and_then(|x| x.as_bool()).unwrap_or(false);
        body.last_event_id = v
            .get("last_event_id")
            .and_then(|x| x.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());
        body.last_reflex = v
            .get("last_reflex")
            .and_then(|x| x.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());
        body
    }
}

fn hostname() -> Option<String> {
    Command::new("hostname")
        .output()
        .ok()
        .and_then(|o| {
            if o.status.success() {
                Some(String::from_utf8_lossy(&o.stdout).trim().to_string())
            } else {
                None
            }
        })
        .filter(|s| !s.is_empty())
}

fn git_state(root: &Path) -> Option<(String, String, bool)> {
    let rev = git(root, &["rev-parse", "--short", "HEAD"])?;
    let branch = git(root, &["rev-parse", "--abbrev-ref", "HEAD"]).unwrap_or_else(|| "HEAD".into());
    let dirty = git(root, &["status", "--porcelain"])
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    Some((rev, branch, dirty))
}

fn git(root: &Path, args: &[&str]) -> Option<String> {
    let out = Command::new("git")
        .args(args)
        .current_dir(root)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if s.is_empty() {
        None
    } else {
        Some(s)
    }
}
