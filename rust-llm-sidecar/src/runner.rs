//! Runner pool — spawn/keep-alive de `llama-server` por modelo .gguf.
//!
//! Cada modelo corre en su propio proceso llama-server en un puerto
//! interno (19100+). LRU: si se supera `max_runners` se mata el menos
//! usado. `kill_on_drop` garantiza que no queden huérfanos si el
//! sidecar muere.

use crate::config::Config;
use crate::models::{ModelEntry, ModelKind};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::net::TcpListener;
use tokio::process::Child;
use tokio::sync::Mutex;

struct Runner {
    port: u16,
    child: Child,
    last_used: Instant,
    last_ok: Instant,
}

struct PoolInner {
    /// key = gguf_path como string.
    runners: HashMap<String, Runner>,
}

pub struct RunnerPool {
    cfg: Arc<Config>,
    http: reqwest::Client,
    inner: Mutex<PoolInner>,
}

impl RunnerPool {
    pub fn new(cfg: Arc<Config>) -> Self {
        Self {
            cfg,
            http: reqwest::Client::builder()
                .timeout(Duration::from_secs(600))
                .build()
                .unwrap_or_default(),
            inner: Mutex::new(PoolInner {
                runners: HashMap::new(),
            }),
        }
    }

    /// URL base del runner que sirve `model` (lo spawnea si hace falta).
    pub async fn ensure(&self, model: &ModelEntry) -> Result<u16, String> {
        if self.cfg.disable_local_llm {
            return Err(format!(
                "local llama-server disabled (BYEBUT_LLM_DISABLE_LOCAL) — model '{}' requires remote provider",
                model.name
            ));
        }
        let key = model.gguf_path.to_string_lossy().to_string();
        let mut inner = self.inner.lock().await;

        // Fast-path: si el proceso sigue vivo (`try_wait() == Ok(None)`) y
        // pasó el health check hace <=10s, evitamos el probe HTTP bajo mutex
        // (causaba falsos kills cuando llama-server estaba ocupado en CPU).
        enum ExistingAction {
            Reuse(u16),
            Probe(u16),
            Replace,
        }
        let action = if let Some(r) = inner.runners.get_mut(&key) {
            match r.child.try_wait() {
                Ok(None) => {
                    if r.last_ok.elapsed() <= Duration::from_secs(10) {
                        r.last_used = Instant::now();
                        ExistingAction::Reuse(r.port)
                    } else {
                        ExistingAction::Probe(r.port)
                    }
                }
                _ => ExistingAction::Replace,
            }
        } else {
            ExistingAction::Replace
        };

        match action {
            ExistingAction::Reuse(port) => return Ok(port),
            ExistingAction::Probe(port) => {
                // Hasta 2 intentos con margen por carga CPU antes de declarar muerto.
                let healthy = self.runner_healthy(port).await || {
                    tokio::time::sleep(Duration::from_millis(250)).await;
                    self.runner_healthy(port).await
                };
                if healthy {
                    if let Some(r) = inner.runners.get_mut(&key) {
                        let now = Instant::now();
                        r.last_used = now;
                        r.last_ok = now;
                    }
                    return Ok(port);
                }
                if let Some(r) = inner.runners.get_mut(&key) {
                    if matches!(r.child.try_wait(), Ok(None)) {
                        tracing::warn!(
                            "[LLM] runner {} (port {}) lento en /health pero proceso vivo — reutilizando sin kill",
                            model.name,
                            port
                        );
                        r.last_used = Instant::now();
                        return Ok(port);
                    }
                }
                if let Some(mut old) = inner.runners.remove(&key) {
                    let _ = old.child.start_kill();
                }
            }
            ExistingAction::Replace => {
                if let Some(mut old) = inner.runners.remove(&key) {
                    let _ = old.child.start_kill();
                }
            }
        }

        // Evicción LRU si estamos en el límite.
        if inner.runners.len() >= self.cfg.max_runners.max(1) {
            if let Some(lru_key) = inner
                .runners
                .iter()
                .min_by_key(|(_, r)| r.last_used)
                .map(|(k, _)| k.clone())
            {
                if let Some(mut victim) = inner.runners.remove(&lru_key) {
                    tracing::info!("[LLM] evicting runner for {}", lru_key);
                    let _ = victim.child.start_kill();
                }
            }
        }

        let port = self.alloc_port().await?;
        tracing::info!(
            "[LLM] spawning llama-server model={} port={} bin={}",
            model.name,
            port,
            self.cfg.llama_bin.display()
        );

        // Sin consola propia (PM2 windowsHide / dev.mjs): sin CREATE_NO_WINDOW
        // el hijo console recibe una ventana NUEVA y visible en el escritorio.
        let mut cmd = rust_shared_modules::hidden_command::hidden_tokio_command(&self.cfg.llama_bin);
        let (ctx_size, parallel_slots) = if model.kind == ModelKind::Embed {
            // nomic-embed-text tiene context_length 2048; ubatch default 512
            // provocaba HTTP 500 con inputs largos y concurrencia CPU alta.
            (self.cfg.ctx_size.min(2048), 1)
        } else {
            (self.cfg.ctx_size, self.cfg.parallel_slots)
        };
        cmd.arg("--model")
            .arg(&model.gguf_path)
            .arg("--host")
            .arg("127.0.0.1")
            .arg("--port")
            .arg(port.to_string())
            .arg("--ctx-size")
            .arg(ctx_size.to_string())
            .arg("--parallel")
            .arg(parallel_slots.to_string())
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .kill_on_drop(true);

        if model.kind == ModelKind::Embed {
            cmd.arg("--embeddings")
                .arg("--batch-size")
                .arg(ctx_size.to_string())
                .arg("--ubatch-size")
                .arg(ctx_size.to_string());
        }

        let child = cmd
            .spawn()
            .map_err(|e| format!("spawn llama-server: {e}"))?;

        // Espera /health hasta runner_ready_secs.
        let deadline = Instant::now() + Duration::from_secs(self.cfg.runner_ready_secs);
        let mut ready = false;
        while Instant::now() < deadline {
            if self.runner_healthy(port).await {
                ready = true;
                break;
            }
            tokio::time::sleep(Duration::from_millis(500)).await;
        }
        if !ready {
            return Err(format!(
                "runner for {} no respondió /health en {}s (puerto {})",
                model.name, self.cfg.runner_ready_secs, port
            ));
        }

        let now = Instant::now();
        inner.runners.insert(
            key,
            Runner {
                port,
                child,
                last_used: now,
                last_ok: now,
            },
        );
        Ok(port)
    }

    /// Estado actual de runners para /health y /api/v1/models.
    pub async fn running(&self) -> HashMap<String, u16> {
        self.inner
            .lock()
            .await
            .runners
            .iter()
            .map(|(k, r)| (k.clone(), r.port))
            .collect()
    }

    pub async fn runner_count(&self) -> usize {
        self.inner.lock().await.runners.len()
    }

    /// Evicta runners idle > idle_secs. Llamado por el reaper periódico.
    pub async fn evict_idle(&self) {
        if self.cfg.idle_secs == 0 {
            return;
        }
        let mut inner = self.inner.lock().await;
        let cutoff = Instant::now() - Duration::from_secs(self.cfg.idle_secs);
        let idle: Vec<String> = inner
            .runners
            .iter()
            .filter(|(_, r)| r.last_used < cutoff)
            .map(|(k, _)| k.clone())
            .collect();
        for key in idle {
            if let Some(mut r) = inner.runners.remove(&key) {
                tracing::info!("[LLM] idle-evicting runner {}", key);
                let _ = r.child.start_kill();
            }
        }
    }

    async fn runner_healthy(&self, port: u16) -> bool {
        let url = format!("http://127.0.0.1:{}/health", port);
        matches!(
            tokio::time::timeout(
                Duration::from_secs(3),
                self.http.get(&url).send()
            )
            .await,
            Ok(Ok(resp)) if resp.status().is_success()
        )
    }

    /// Puerto libre para un runner nuevo.
    async fn alloc_port(&self) -> Result<u16, String> {
        for i in 0..1000u32 {
            let candidate = self.cfg.runner_port_base.saturating_add(i as u16);
            if TcpListener::bind(("127.0.0.1", candidate)).await.is_ok() {
                return Ok(candidate);
            }
        }
        Err("no free runner port".to_string())
    }
}
