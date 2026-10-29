//! Security Sentry - Sovereign Guardian with Kill-Switch & Path Auditing
//!
//! Provides lock-free atomic kill-switch for emergency security lockdown,
//! path blacklist protection for sensitive files/directories, and SHA-256
//! audit logging for all access attempts.
//!
//! # Features
//!
//! - **Atomic Kill-Switch**: Lock-free `AtomicBool` for instant emergency shutdown
//! - **Path Blacklist**: Protects `.env`, `.git`, `keys/`, `AGENTS.md`, `migrations/`, etc.
//! - **SHA-256 Audit Log**: Complete audit trail with cryptographic hashing
//! - **Zero Panic**: All operations fail gracefully with explicit status codes
//!
//! # Examples
//!
//! ```ignore
//! let sentry = SecuritySentry::new();
//!
//! // Validate path access
//! match sentry.validate_path_access("/home/app/.env") {
//!     AccessStatus::AccessDenied => eprintln!("Blacklisted path"),
//!     AccessStatus::AuditLogged => println!("Access logged"),
//!     AccessStatus::KillSwitchActive => eprintln!("Emergency lockdown!"),
//! }
//!
//! // Activate kill-switch for emergency
//! sentry.activate_kill_switch();
//! ```

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

/// Access status returned from security validation
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AccessStatus {
    /// Path is blacklisted - access denied
    AccessDenied,
    /// Operation successfully audited and logged
    AuditLogged,
    /// Kill-switch activated - all operations blocked
    KillSwitchActive,
    /// Unexpected error during validation
    ValidationError,
}

/// Audit log entry for security events
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLogEntry {
    /// When the access was attempted
    pub timestamp: DateTime<Utc>,
    /// What action was attempted
    pub action: String,
    /// Which path/resource was accessed
    pub path: String,
    /// SHA-256 hash of the path (hex-encoded)
    pub hash: String,
    /// Result of the access attempt
    pub status: AccessStatus,
}

/// Global security kill-switch - lock-free atomic boolean
static SECURITY_KILL_SWITCH: AtomicBool = AtomicBool::new(false);

/// Security Sentry - Main guardian struct
pub struct SecuritySentry {
    /// In-memory audit log (last 1000 entries)
    audit_log: Mutex<Vec<AuditLogEntry>>,
    /// Maximum audit log entries before rotation
    max_log_entries: usize,
}

impl SecuritySentry {
    /// Create a new SecuritySentry instance
    pub fn new() -> Self {
        Self {
            audit_log: Mutex::new(Vec::with_capacity(1000)),
            max_log_entries: 1000,
        }
    }

    /// Check if kill-switch is currently active (lock-free check)
    pub fn is_kill_switch_active(&self) -> bool {
        SECURITY_KILL_SWITCH.load(Ordering::SeqCst)
    }

    /// Activate the kill-switch (lock-free operation)
    pub fn activate_kill_switch(&self) {
        SECURITY_KILL_SWITCH.store(true, Ordering::SeqCst);
    }

    /// Deactivate the kill-switch (lock-free operation)
    pub fn deactivate_kill_switch(&self) {
        SECURITY_KILL_SWITCH.store(false, Ordering::SeqCst);
    }

    /// Toggle the kill-switch state (lock-free operation)
    pub fn toggle_kill_switch(&self) -> bool {
        // Atomic compare-and-swap pattern for toggle
        loop {
            let current = SECURITY_KILL_SWITCH.load(Ordering::SeqCst);
            let new_value = !current;
            match SECURITY_KILL_SWITCH.compare_exchange(
                current,
                new_value,
                Ordering::SeqCst,
                Ordering::SeqCst,
            ) {
                Ok(_) => return new_value,
                Err(_) => continue, // Retry on contention
            }
        }
    }

    /// Get the current state of the kill-switch
    pub fn get_kill_switch_state(&self) -> bool {
        SECURITY_KILL_SWITCH.load(Ordering::SeqCst)
    }

    /// Check if a path is blacklisted
    fn is_path_blacklisted(path: &str) -> bool {
        let normalized_path = path.to_lowercase();

        // Blacklist patterns
        let blacklist_patterns = [
            // Environment files
            ".env",
            ".env.local",
            ".env.test",
            ".env.example",
            ".env.staging",
            ".env.production",
            ".env.railway",
            // Git directory
            ".git",
            ".gitignore",
            ".github",
            // Keys and secrets
            "keys/",
            "key/",
            "private_key",
            "private_keys/",
            "secrets/",
            "secret/",
            ".ssh/",
            // Migrations
            "migrations/",
            "migration/",
            // Critical documentation
            "agents.md",
            "agent.md",
            // Configuration
            "config/",
            "credentials.json",
            "credentials.yaml",
            ".aws/",
            // System files
            "/etc/",
            "/root/",
            "/proc/",
            "/sys/",
            "/dev/",
        ];

        for pattern in &blacklist_patterns {
            if normalized_path.contains(pattern) {
                return true;
            }
        }

        false
    }

    /// Compute SHA-256 hash of a path (hex-encoded)
    pub fn compute_path_hash(path: &str) -> String {
        let mut hasher = Sha256::new();
        hasher.update(path.as_bytes());
        format!("{:x}", hasher.finalize())
    }

    /// Validate path access and log the attempt
    pub fn validate_path_access(&self, path: &str) -> AccessStatus {
        // First check: is kill-switch active?
        if self.is_kill_switch_active() {
            let entry = AuditLogEntry {
                timestamp: Utc::now(),
                action: "path_access_attempt_blocked".to_string(),
                path: path.to_string(),
                hash: Self::compute_path_hash(path),
                status: AccessStatus::KillSwitchActive,
            };
            self.log_entry(entry);
            return AccessStatus::KillSwitchActive;
        }

        // Second check: is path blacklisted?
        if Self::is_path_blacklisted(path) {
            let entry = AuditLogEntry {
                timestamp: Utc::now(),
                action: "blacklisted_path_access".to_string(),
                path: path.to_string(),
                hash: Self::compute_path_hash(path),
                status: AccessStatus::AccessDenied,
            };
            self.log_entry(entry);
            return AccessStatus::AccessDenied;
        }

        // Access allowed - log it
        let entry = AuditLogEntry {
            timestamp: Utc::now(),
            action: "allowed_path_access".to_string(),
            path: path.to_string(),
            hash: Self::compute_path_hash(path),
            status: AccessStatus::AuditLogged,
        };
        self.log_entry(entry);
        AccessStatus::AuditLogged
    }

    /// Log an audit entry (internal)
    fn log_entry(&self, entry: AuditLogEntry) {
        if let Ok(mut log) = self.audit_log.lock() {
            // Keep only last 1000 entries
            if log.len() >= self.max_log_entries {
                log.remove(0);
            }
            log.push(entry);
        }
    }

    /// Get a copy of the audit log
    pub fn get_audit_log(&self) -> Vec<AuditLogEntry> {
        self.audit_log
            .lock()
            .map(|log| log.clone())
            .unwrap_or_default()
    }

    /// Clear the audit log
    pub fn clear_audit_log(&self) {
        if let Ok(mut log) = self.audit_log.lock() {
            log.clear();
        }
    }

    /// Get the count of audit entries
    pub fn audit_log_count(&self) -> usize {
        self.audit_log.lock().map(|log| log.len()).unwrap_or(0)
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

    static SECURITY_SENTRY_TEST_LOCK: Mutex<()> = Mutex::new(());

    fn lock_security_sentry_tests() -> std::sync::MutexGuard<'static, ()> {
        SECURITY_SENTRY_TEST_LOCK
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    #[test]
    fn test_kill_switch_toggles() {
        let _guard = lock_security_sentry_tests();
        let sentry = SecuritySentry::new();
        sentry.deactivate_kill_switch();
        assert!(!sentry.get_kill_switch_state());

        sentry.activate_kill_switch();
        assert!(sentry.get_kill_switch_state());

        sentry.deactivate_kill_switch();
        assert!(!sentry.get_kill_switch_state());

        let new_state = sentry.toggle_kill_switch();
        assert!(new_state);

        let another_state = sentry.toggle_kill_switch();
        assert!(!another_state);
    }

    #[test]
    fn test_kill_switch_blocks_operations() {
        let _guard = lock_security_sentry_tests();
        let sentry = SecuritySentry::new();
        sentry.deactivate_kill_switch();

        // Normal access should succeed
        let status = sentry.validate_path_access("/home/user/data.txt");
        assert_eq!(status, AccessStatus::AuditLogged);

        // Activate kill-switch
        sentry.activate_kill_switch();

        // All access should be blocked
        let status = sentry.validate_path_access("/home/user/data.txt");
        assert_eq!(status, AccessStatus::KillSwitchActive);

        let status = sentry.validate_path_access("/home/user/.env");
        assert_eq!(status, AccessStatus::KillSwitchActive);

        // Deactivate and verify normal operation resumes
        sentry.deactivate_kill_switch();
        let status = sentry.validate_path_access("/home/user/data.txt");
        assert_eq!(status, AccessStatus::AuditLogged);
    }

    #[test]
    fn test_env_file_blocked() {
        let _guard = lock_security_sentry_tests();
        let sentry = SecuritySentry::new();
        sentry.deactivate_kill_switch();

        let status = sentry.validate_path_access(".env");
        assert_eq!(status, AccessStatus::AccessDenied);

        let status = sentry.validate_path_access(".env.local");
        assert_eq!(status, AccessStatus::AccessDenied);

        let status = sentry.validate_path_access("/app/.env.staging");
        assert_eq!(status, AccessStatus::AccessDenied);
    }

    #[test]
    fn test_git_directory_blocked() {
        let _guard = lock_security_sentry_tests();
        let sentry = SecuritySentry::new();
        sentry.deactivate_kill_switch();

        let status = sentry.validate_path_access(".git");
        assert_eq!(status, AccessStatus::AccessDenied);

        let status = sentry.validate_path_access(".git/config");
        assert_eq!(status, AccessStatus::AccessDenied);

        let status = sentry.validate_path_access(".github/workflows");
        assert_eq!(status, AccessStatus::AccessDenied);

        let status = sentry.validate_path_access(".gitignore");
        assert_eq!(status, AccessStatus::AccessDenied);
    }

    #[test]
    fn test_agents_md_blocked() {
        let _guard = lock_security_sentry_tests();
        let sentry = SecuritySentry::new();
        sentry.deactivate_kill_switch();

        let status = sentry.validate_path_access("AGENTS.md");
        assert_eq!(status, AccessStatus::AccessDenied);

        let status = sentry.validate_path_access("agents.md");
        assert_eq!(status, AccessStatus::AccessDenied);

        let status = sentry.validate_path_access("/root/AGENTS.md");
        assert_eq!(status, AccessStatus::AccessDenied);
    }

    #[test]
    fn test_keys_directory_blocked() {
        let _guard = lock_security_sentry_tests();
        let sentry = SecuritySentry::new();
        sentry.deactivate_kill_switch();

        let status = sentry.validate_path_access("keys/");
        assert_eq!(status, AccessStatus::AccessDenied);

        let status = sentry.validate_path_access("private_keys/app.key");
        assert_eq!(status, AccessStatus::AccessDenied);

        let status = sentry.validate_path_access("/home/user/.ssh/id_rsa");
        assert_eq!(status, AccessStatus::AccessDenied);
    }

    #[test]
    fn test_normal_path_allowed() {
        let _guard = lock_security_sentry_tests();
        let sentry = SecuritySentry::new();
        sentry.deactivate_kill_switch();

        let status = sentry.validate_path_access("/home/user/data.txt");
        assert_eq!(status, AccessStatus::AuditLogged);

        let status = sentry.validate_path_access("src/main.rs");
        assert_eq!(status, AccessStatus::AuditLogged);

        let status = sentry.validate_path_access("/var/log/app.log");
        assert_eq!(status, AccessStatus::AuditLogged);

        let status = sentry.validate_path_access("./documents/report.pdf");
        assert_eq!(status, AccessStatus::AuditLogged);
    }

    #[test]
    fn test_audit_log_entry_created() {
        let _guard = lock_security_sentry_tests();
        let sentry = SecuritySentry::new();
        sentry.deactivate_kill_switch();

        assert_eq!(sentry.audit_log_count(), 0);

        sentry.validate_path_access("/home/user/data.txt");
        assert_eq!(sentry.audit_log_count(), 1);

        sentry.validate_path_access(".env");
        assert_eq!(sentry.audit_log_count(), 2);

        sentry.validate_path_access("/home/user/another.txt");
        assert_eq!(sentry.audit_log_count(), 3);

        let log = sentry.get_audit_log();
        assert_eq!(log.len(), 3);
        assert_eq!(log[0].action, "allowed_path_access");
        assert_eq!(log[1].action, "blacklisted_path_access");
        assert_eq!(log[2].action, "allowed_path_access");
    }

    #[test]
    fn test_audit_hash_correct() {
        let _guard = lock_security_sentry_tests();
        let sentry = SecuritySentry::new();
        sentry.deactivate_kill_switch();

        let path = "/home/user/data.txt";
        sentry.validate_path_access(path);

        let log = sentry.get_audit_log();
        assert_eq!(log.len(), 1);

        let computed_hash = SecuritySentry::compute_path_hash(path);
        assert_eq!(log[0].hash, computed_hash);

        // Verify SHA-256 is deterministic
        let hash2 = SecuritySentry::compute_path_hash(path);
        assert_eq!(computed_hash, hash2);

        // Verify different paths have different hashes
        let hash_different = SecuritySentry::compute_path_hash("/other/path.txt");
        assert_ne!(computed_hash, hash_different);

        // Hash should be 64 hex characters (SHA-256 = 256 bits = 32 bytes = 64 hex chars)
        assert_eq!(computed_hash.len(), 64);
    }

    #[test]
    fn test_audit_log_rotation() {
        let _guard = lock_security_sentry_tests();
        let sentry = SecuritySentry::new();
        sentry.deactivate_kill_switch();

        // Add 1500 entries (exceeds max of 1000)
        for i in 0..1500 {
            sentry.validate_path_access(&format!("/path/file_{}.txt", i));
        }

        // Should only keep last 1000
        assert_eq!(sentry.audit_log_count(), 1000);

        let log = sentry.get_audit_log();
        // First entry should be from file_500 (entries 0-499 rotated out)
        assert!(log[0].path.contains("file_500"));
    }
}
