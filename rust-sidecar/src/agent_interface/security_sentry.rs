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
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::RwLock;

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
            let reason = "KILL-SWITCH IS ACTIVE: All modifications to disk are frozen by operator"
                .to_string();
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

        // 4. Enforce workspace containment (entire repository workspace allowed)
        let is_not_traversal = !normalized.contains("../") && !normalized.starts_with('/');
        if !is_not_traversal {
            let reason = "Target file is outside the permitted repository workspace".to_string();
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

#[cfg(test)]
mod tests {
    use super::*;

    // ─── R6.1: Kill-Switch atómico ────────────────────────────────────────────

    #[tokio::test]
    async fn test_kill_switch_starts_armed() {
        let sentry = SecuritySentry::new();
        assert!(
            sentry.is_armed(),
            "Sentry debe arrancar en estado ARMED (true)"
        );
    }

    #[tokio::test]
    async fn test_kill_switch_can_be_frozen() {
        let sentry = SecuritySentry::new();
        sentry.set_armed(false);
        assert!(
            !sentry.is_armed(),
            "Kill-Switch debe congelar el sentry (false)"
        );
    }

    #[tokio::test]
    async fn test_kill_switch_blocks_all_writes_when_frozen() {
        let sentry = SecuritySentry::new();
        sentry.set_armed(false); // activar Kill-Switch
        let result = sentry.validate_write_permission("src/any_file.rs").await;
        assert!(
            result.is_err(),
            "Con Kill-Switch activo, toda escritura debe ser denegada"
        );
        let msg = result.unwrap_err();
        assert!(
            msg.contains("KILL-SWITCH"),
            "El mensaje de error debe mencionar KILL-SWITCH, got: {}",
            msg
        );
    }

    #[tokio::test]
    async fn test_kill_switch_can_be_rearmed() {
        let sentry = SecuritySentry::new();
        sentry.set_armed(false);
        sentry.set_armed(true);
        assert!(sentry.is_armed(), "Sentry debe poder ser re-armado");
        let result = sentry.validate_write_permission("src/normal_file.rs").await;
        assert!(
            result.is_ok(),
            "Ruta normal debe ser aceptada tras re-armar"
        );
    }

    // ─── R6.2: Path blacklist (.env, .git, keys, migrations, AGENTS.md) ──────

    #[tokio::test]
    async fn test_path_blacklist_env_file() {
        let sentry = SecuritySentry::new();
        let result = sentry.validate_write_permission(".env").await;
        assert!(result.is_err(), ".env debe estar bloqueado");
    }

    #[tokio::test]
    async fn test_path_blacklist_env_local() {
        let sentry = SecuritySentry::new();
        let result = sentry.validate_write_permission(".env.local").await;
        assert!(
            result.is_err(),
            ".env.local debe estar bloqueado (contiene .env)"
        );
    }

    #[tokio::test]
    async fn test_path_blacklist_git_directory() {
        let sentry = SecuritySentry::new();
        let result = sentry.validate_write_permission(".git/config").await;
        assert!(result.is_err(), ".git/ debe estar bloqueado");
    }

    #[tokio::test]
    async fn test_path_blacklist_private_key_rsa() {
        let sentry = SecuritySentry::new();
        let result = sentry.validate_write_permission("secrets/id_rsa").await;
        assert!(result.is_err(), "id_rsa debe estar bloqueado");
    }

    #[tokio::test]
    async fn test_path_blacklist_private_key_ed25519() {
        let sentry = SecuritySentry::new();
        let result = sentry.validate_write_permission("secrets/id_ed25519").await;
        assert!(result.is_err(), "id_ed25519 debe estar bloqueado");
    }

    #[tokio::test]
    async fn test_path_blacklist_pem_file() {
        let sentry = SecuritySentry::new();
        let result = sentry.validate_write_permission("certs/server.pem").await;
        assert!(result.is_err(), ".pem debe estar bloqueado");
    }

    #[tokio::test]
    async fn test_path_blacklist_key_file() {
        let sentry = SecuritySentry::new();
        let result = sentry.validate_write_permission("certs/server.key").await;
        assert!(result.is_err(), ".key debe estar bloqueado");
    }

    #[tokio::test]
    async fn test_path_blacklist_migrations() {
        let sentry = SecuritySentry::new();
        let result = sentry
            .validate_write_permission("supabase/migrations/20260827000001_fix.sql")
            .await;
        assert!(result.is_err(), "supabase/migrations/ debe estar bloqueado");
    }

    #[tokio::test]
    async fn test_path_blacklist_agents_md() {
        let sentry = SecuritySentry::new();
        let result = sentry.validate_write_permission("AGENTS.md").await;
        assert!(result.is_err(), "AGENTS.md debe estar bloqueado");
    }

    #[tokio::test]
    async fn test_path_blacklist_cargo_lock() {
        let sentry = SecuritySentry::new();
        let result = sentry.validate_write_permission("Cargo.lock").await;
        assert!(result.is_err(), "Cargo.lock debe estar bloqueado");
    }

    #[tokio::test]
    async fn test_path_traversal_blocked() {
        let sentry = SecuritySentry::new();
        let result = sentry
            .validate_write_permission("../../../etc/passwd")
            .await;
        assert!(result.is_err(), "Path traversal ../ debe estar bloqueado");
    }

    #[tokio::test]
    async fn test_safe_path_is_allowed() {
        let sentry = SecuritySentry::new();
        let result = sentry
            .validate_write_permission("src/modules/my_feature.rs")
            .await;
        assert!(result.is_ok(), "Ruta de código normal debe ser permitida");
    }

    // ─── R6.3: SHA-256 file integrity auditing ────────────────────────────────

    #[test]
    fn test_sha256_hash_is_deterministic() {
        let sentry = SecuritySentry::new();
        let content = "Hello, ByeBut Security Sentry!";
        let hash1 = sentry.compute_hash(content);
        let hash2 = sentry.compute_hash(content);
        assert_eq!(
            hash1, hash2,
            "SHA-256 debe ser determinístico para el mismo input"
        );
    }

    #[test]
    fn test_sha256_hash_is_256_bit_hex() {
        let sentry = SecuritySentry::new();
        let hash = sentry.compute_hash("test payload");
        // SHA-256 = 32 bytes = 64 hex chars
        assert_eq!(hash.len(), 64, "SHA-256 debe producir 64 caracteres hex");
        assert!(
            hash.chars().all(|c| c.is_ascii_hexdigit()),
            "Hash debe ser hex válido"
        );
    }

    #[test]
    fn test_sha256_different_content_different_hash() {
        let sentry = SecuritySentry::new();
        let hash_a = sentry.compute_hash("content_A");
        let hash_b = sentry.compute_hash("content_B");
        assert_ne!(
            hash_a, hash_b,
            "Contenidos distintos deben producir hashes distintos"
        );
    }

    // ─── R6.4: Audit log (últimas 100 violaciones) ───────────────────────────

    #[tokio::test]
    async fn test_audit_log_records_violations() {
        let sentry = SecuritySentry::new();
        // Provocar violación bloqueando .env
        let _ = sentry.validate_write_permission(".env").await;
        let status = sentry.get_status().await;
        assert!(
            status.blocked_attempts_count > 0,
            "Audit log debe registrar la violación"
        );
    }

    #[tokio::test]
    async fn test_audit_log_capped_at_100() {
        let sentry = SecuritySentry::new();
        // Generar 110 violaciones
        for i in 0..110 {
            let _ = sentry
                .validate_write_permission(&format!(".env.fake_{}", i))
                .await;
        }
        let violations = sentry.violations.read().await;
        assert!(
            violations.len() <= 100,
            "El audit log no debe superar 100 entradas, tiene: {}",
            violations.len()
        );
    }

    #[tokio::test]
    async fn test_kill_switch_violation_is_logged() {
        let sentry = SecuritySentry::new();
        sentry.set_armed(false);
        let _ = sentry.validate_write_permission("src/safe_path.rs").await;
        let status = sentry.get_status().await;
        assert!(
            status.blocked_attempts_count > 0,
            "Kill-Switch block debe quedar en el audit log"
        );
    }

    // ─── R6.5: Sentry llamado antes de escritura (get_status integrado) ───────

    #[tokio::test]
    async fn test_get_status_returns_all_fields() {
        let sentry = SecuritySentry::new();
        let status = sentry.get_status().await;
        assert!(status.is_armed, "Estado inicial debe ser armado");
        assert!(
            !status.protected_patterns.is_empty(),
            "Debe listar patrones protegidos"
        );
        assert!(status.timestamp_ms > 0, "Timestamp debe estar presente");
        assert!(
            status.state_label.contains("ARMED"),
            "Label debe indicar ARMED"
        );
    }
}
