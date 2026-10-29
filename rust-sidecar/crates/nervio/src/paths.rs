use crate::{err, Result};
use std::fs;
use std::path::{Path, PathBuf};

/// Layout of the nervous system on disk. Works on a repo, a device, a USB stick.
#[derive(Debug, Clone)]
pub struct NervioDir {
    /// Project / device root (parent of `.nervio`, or the dir itself if named `.nervio`).
    pub root: PathBuf,
    pub nervio: PathBuf,
}

impl NervioDir {
    pub fn new(root: impl Into<PathBuf>) -> Self {
        let root = root.into();
        let nervio = if root.file_name().and_then(|s| s.to_str()) == Some(".nervio") {
            root.clone()
        } else {
            root.join(".nervio")
        };
        let root = nervio
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."));
        Self { root, nervio }
    }

    /// Walk up from `start` looking for `.nervio/` or `nervio.toml`.
    pub fn discover(start: impl AsRef<Path>) -> Result<Self> {
        let start = start.as_ref();
        let start = if start.as_os_str().is_empty() {
            Path::new(".")
        } else {
            start
        };
        let mut cur = if start.is_absolute() {
            start.to_path_buf()
        } else {
            std::env::current_dir()?.join(start)
        };
        if cur.is_file() {
            cur = cur.parent().unwrap_or(Path::new(".")).to_path_buf();
        }
        loop {
            if cur.join(".nervio").is_dir() || cur.join("nervio.toml").is_file() {
                return Ok(Self::new(cur));
            }
            if cur.join(".nervio").is_file() {
                return err("`.nervio` exists as a file, expected a directory");
            }
            match cur.parent() {
                Some(p) if p != cur => cur = p.to_path_buf(),
                _ => break,
            }
        }
        // Default: current working dir — caller may init.
        Ok(Self::new(std::env::current_dir()?))
    }

    pub fn ensure_layout(&self) -> Result<()> {
        fs::create_dir_all(&self.nervio)?;
        fs::create_dir_all(self.cells_dir())?;
        fs::create_dir_all(self.decisions_dir())?;
        for p in [
            self.body_path(),
            self.graph_path(),
            self.events_path(),
            self.commitments_path(),
            self.decisions_path(),
            self.handoff_path(),
        ] {
            if !p.exists() {
                match p.extension().and_then(|s| s.to_str()) {
                    Some("json") => fs::write(&p, "{}\n")?,
                    Some("jsonl") | Some("md") => fs::write(&p, "")?,
                    _ => {}
                }
            }
        }
        // Kill switch: default armado, sin disparar.
        let kp = self.kill_path();
        if !kp.exists() {
            let ks = crate::kill::KillSwitch::default_armed();
            ks.save(&kp)?;
        }
        Ok(())
    }

    pub fn config_path(&self) -> PathBuf {
        // Prefer `.nervio/nervio.toml`, fall back to root `nervio.toml`.
        let inner = self.nervio.join("nervio.toml");
        if inner.exists() {
            inner
        } else {
            let outer = self.root.join("nervio.toml");
            if outer.exists() {
                outer
            } else {
                inner
            }
        }
    }

    pub fn reflexes_path(&self) -> PathBuf {
        self.nervio.join("reflexes.toml")
    }
    pub fn body_path(&self) -> PathBuf {
        self.nervio.join("body.json")
    }
    pub fn graph_path(&self) -> PathBuf {
        self.nervio.join("graph.json")
    }
    pub fn events_path(&self) -> PathBuf {
        self.nervio.join("events.jsonl")
    }
    pub fn commitments_path(&self) -> PathBuf {
        self.nervio.join("commitments.jsonl")
    }
    pub fn decisions_path(&self) -> PathBuf {
        self.nervio.join("decisions.md")
    }
    pub fn handoff_path(&self) -> PathBuf {
        self.nervio.join("handoff.md")
    }
    pub fn kill_path(&self) -> PathBuf {
        self.nervio.join("kill.json")
    }
    pub fn cells_dir(&self) -> PathBuf {
        self.nervio.join("cells")
    }
    pub fn decisions_dir(&self) -> PathBuf {
        self.nervio.join("decisions")
    }
    pub fn decision_log_path(&self) -> PathBuf {
        self.nervio.join("decisions.jsonl")
    }
}
