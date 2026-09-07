//! Security Sentry Guard - Sovereign Guardian & Kill-Switch for ByeBut
//!
//! Provides:
//! - Lock-free, zero-latency Kill-Switch using AtomicBool
//! - Protected path verification (blacklists .env, .git, keys, migrations, sensitive configs)
//! - Path sanitization & traversal defense
//! - File integrity auditing with SHA-256 hashing
//! - Audit log of blocked mutation attempts

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tokio::sync::RwLock;
use std::time::{SystemTime, UNIX_EPOCH};

/// System status reported by the Security Sentry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SentryStatus {
    /// True if the system is armed and in normal protected mode.
    /// If false, the Kill-Switch is active and all writes are completely frozen.
    pub is_armed: bool,
    /// Human-readable state
    pub state_label: String,
    /// Blacklisted sensitive path prefixes
    pub protected_patterns: Vec<String>,
    /// Total blocked attempts since boot
    pub blocked_attempts_count: usize,
    /// Recent security violations logged
    pub recent_violations: Vec<SecurityViolation>,
    /// Timestamp of status check
    pub timestamp_ms: u64,
}

/// Record of a blocked access or write attempt
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityViolation {
    pub path: String,
    pub reason: String,
    pub timestamp_ms: u64,
}

/// Request to toggle or inspect the kill-switch
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KillSwitchRequest {
    /// Desired state: true to arm (allow guarded writes), false to kill/freeze (block all writes)
    pub arm: bool,
    /// Optional authorization key or note from operator
    pub reason: Option<String>,
}

/// The sovereign Security Sentry
pub struct SecuritySentry {
    /// Kill-Switch flag: true = armed & operating, false = KILLED/FROZEN (zero writes allowed)
    armed: AtomicBool,
    /// Forbidden path substrings and patterns that can NEVER be written to
    forbidden_patterns: HashSet<String>,
    /// Audit log of violations
    violations: Arc<RwLock<Vec<SecurityViolation>>>,
}

impl SecuritySentry {
    pub fn new() -> Self {
        let mut forbidden = HashSet::new();
        // Sensitive credentials and environment files
        forbidden.insert(".env".to_string());
        forbidden.insert(".git".to_string());
        forbidden.insert("id_rsa".to_string());
        forbidden.insert("id_ed25519".to_string());
        forbidden.insert(".pem".to_string());
        forbidden.insert(".key".to_string());
        // Database migrations and schemas (cannot be modified in-place by agent)
        forbidden.insert("supabase/migrations".to_string());
        forbidden.insert("migrations.DEPRECATED".to_string());
        // Security-critical and identity configs
        forbidden.insert("AGENTS.md".to_string());
        forbidden.insert("Cargo.lock".to_string());
        forbidden.insert("package-lock.json".to_string());

        Self {
            armed: AtomicBool::new(true), // Defaults to armed & safe
            forbidden_patterns: forbidden,
            violations: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Check if the Kill-Switch is active.
    /// Returns true if armed (normal operation), false if killed/frozen.
    #[inline]
    pub fn is_armed(&self) -> bool {
        self.armed.load(Ordering::SeqCst)
    }

    /// Toggle the Kill-Switch
    pub fn set_armed(&self, armed: bool) {
        self.armed.store(armed, Ordering::SeqCst);
    }

    /// Validate whether a given file path is permitted to be modified.
    /// Returns Ok(()) if safe, or Err(String) with the rejection reason.
    pub async fn validate_write_permission(&self, file_path: &str) -> Result<(), String> {
        // 1. Check Kill-Switch
        if !self.is_armed() {
            let reason = "KILL-SWITCH IS ACTIVE: All modifications to disk are frozen by operator".to_string();
            self.record_violation(file_path, &reason).await;
            return Err(reason);
        }

        // 2. Check path traversal
        let normalized = file_path.replace('\\', "/");
        if normalized.contains("../") || normalized.starts_with('/') {
            let reason = "Path traversal or root path access denied".to_string();
            self.record_violation(file_path, &reason).await;
            return Err(reason);
        }

        // 3. Check forbidden patterns
        for pattern in &self.forbidden_patterns {
            if normalized.contains(pattern) {
                let reason = format!("Target file contains protected pattern: '{}'", pattern);
                self.record_violation(file_path, &reason).await;
                return Err(reason);
            }
        }

        // 4. Enforce workspace containment (only allowed directories)
        let is_allowed_dir = normalized.starts_with("landing-next/")
            || normalized.starts_with("server/")
            || normalized.starts_with("device-agent/")
            || normalized.starts_with("rust-sidecar/src/");

        if !is_allowed_dir {
            let reason = "Target file is outside the permitted writable workspaces".to_string();
            self.record_violation(file_path, &reason).await;
            return Err(reason);
        }

        Ok(())
    }

    /// Compute SHA-256 hash of a content string for tamper verification
    pub fn compute_hash(&self, content: &str) -> String {
        let mut hasher = Sha256::new();
        hasher.update(content.as_bytes());
        format!("{:x}", hasher.finalize())
    }

    /// Record a security violation to the audit log
    async fn record_violation(&self, path: &str, reason: &str) {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;

        let violation = SecurityViolation {
            path: path.to_string(),
            reason: reason.to_string(),
            timestamp_ms: now,
        };

        let mut lock = self.violations.write().await;
        // Keep last 100 violations to prevent memory leak
        if lock.len() >= 100 {
            lock.remove(0);
        }
        lock.push(violation);
    }

    /// Get current sentry status report
    pub async fn get_status(&self) -> SentryStatus {
        let is_armed = self.is_armed();
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;

        let violations = self.violations.read().await.clone();

        SentryStatus {
            is_armed,
            state_label: if is_armed {
                "ARMED (PROTECTED)".to_string()
            } else {
                "FROZEN (KILL-SWITCH ACTIVE)".to_string()
            },
            protected_patterns: self.forbidden_patterns.iter().cloned().collect(),
            blocked_attempts_count: violations.len(),
            recent_violations: violations.into_iter().rev().take(10).collect(),
            timestamp_ms: now,
        }
    }
}

impl Default for SecuritySentry {
    fn default() -> Self {
        Self::new()
    }
}
