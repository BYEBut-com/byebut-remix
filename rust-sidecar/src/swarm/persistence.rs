//! LocalFirst Encrypted Persistence for the Swarm System (Multi-tenant)
//!
//! # ADR: Multi-Tenant Persistence Design
//!
//! Swarm state (decision log + learned thresholds) is persisted in tenant-isolated
//! encrypted files: `$SWARM_DATA_DIR/tenants/<tenant_id>/swarm_state.enc`.
//!
//! ## Encryption & Multi-Tenant Isolation
//! - Master Key: `SWARM_ENCRYPTION_KEY` environment variable (hashed with SHA-256 to 32 bytes).
//! - Tenant Key Derivation: HMAC-SHA256(`master_key`, `tenant_id`) → 32-byte unique key per tenant.
//!   This ensures complete cryptographic isolation between families/organizations.
//! - Algorithm: AES-256-GCM.
//! - Nonce: 12 random bytes prepended to each ciphertext.

use crate::swarm::types::{AgentDecision, LearnedThresholds, DEFAULT_TENANT_ID};
use anyhow::{anyhow, Context, Result};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use ring::aead::{
    Aad, BoundKey, Nonce, NonceSequence, OpeningKey, SealingKey, UnboundKey, AES_256_GCM, NONCE_LEN,
};
use ring::digest;
use ring::error::Unspecified;
use ring::hmac;
use ring::rand::{SecureRandom, SystemRandom};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tracing::{debug, info, warn};

// ─────────────────────────────────────────────────────────────────────────────
// Internal state snapshot
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Default)]
struct SwarmStateSnapshot {
    tenant_id: String,
    decisions: Vec<AgentDecision>,
    thresholds: LearnedThresholds,
    #[serde(default = "default_schema_version")]
    schema_version: u32,
}

fn default_schema_version() -> u32 {
    1
}

// ─────────────────────────────────────────────────────────────────────────────
// One-shot nonce
// ─────────────────────────────────────────────────────────────────────────────

struct OneShotNonce([u8; NONCE_LEN]);

impl NonceSequence for OneShotNonce {
    fn advance(&mut self) -> std::result::Result<Nonce, Unspecified> {
        Ok(Nonce::assume_unique_for_key(self.0))
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// SwarmPersistenceStore
// ─────────────────────────────────────────────────────────────────────────────

pub struct SwarmPersistenceStore {
    master_key_bytes: Option<[u8; 32]>,
    rng: SystemRandom,
}

impl SwarmPersistenceStore {
    pub fn data_dir() -> PathBuf {
        std::env::var("SWARM_DATA_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("./data"))
    }

    pub fn tenant_path(tenant_id: &str) -> PathBuf {
        let sanitized = tenant_id.replace(['/', '\\', '.', ' '], "_");
        Self::data_dir()
            .join("tenants")
            .join(sanitized)
            .join("swarm_state.enc")
    }

    pub fn new() -> Result<Self> {
        let dir = Self::data_dir();
        std::fs::create_dir_all(&dir)
            .with_context(|| format!("Creating SWARM_DATA_DIR at {:?}", dir))?;

        let master_key_bytes = Self::load_master_key_from_env()?;

        Ok(Self {
            master_key_bytes,
            rng: SystemRandom::new(),
        })
    }

    pub fn has_key(&self) -> bool {
        self.master_key_bytes.is_some()
    }

    /// Derive a tenant-specific 32-byte AES key using HMAC-SHA256.
    fn derive_tenant_key(&self, tenant_id: &str) -> Option<[u8; 32]> {
        let master = self.master_key_bytes?;
        let s_key = hmac::Key::new(hmac::HMAC_SHA256, &master);
        let tag = hmac::sign(&s_key, tenant_id.as_bytes());
        let mut tenant_key = [0u8; 32];
        tenant_key.copy_from_slice(tag.as_ref());
        Some(tenant_key)
    }

    /// Save state for a specific tenant.
    pub fn save_tenant(
        &self,
        tenant_id: &str,
        decisions: &[AgentDecision],
        thresholds: &LearnedThresholds,
    ) -> Result<()> {
        let path = Self::tenant_path(tenant_id);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }

        let snapshot = SwarmStateSnapshot {
            tenant_id: tenant_id.to_string(),
            decisions: decisions.to_vec(),
            thresholds: thresholds.clone(),
            schema_version: 1,
        };

        let json = serde_json::to_string(&snapshot).context("Serializing swarm state")?;

        let encoded = if let Some(key) = self.derive_tenant_key(tenant_id) {
            self.encrypt(json.as_bytes(), &key)?
        } else {
            warn!(
                "SwarmPersistenceStore: No encryption key for tenant {}. Storing plaintext state.",
                tenant_id
            );
            format!("PLAINTEXT:{}", B64.encode(json.as_bytes()))
        };

        std::fs::write(&path, encoded)
            .with_context(|| format!("Writing swarm state to {:?}", path))?;

        debug!(
            "SwarmPersistenceStore: Saved {} decisions for tenant '{}' to {:?}",
            decisions.len(),
            tenant_id,
            path
        );
        Ok(())
    }

    /// Save default tenant state (backward compat helper).
    pub fn save(&self, decisions: &[AgentDecision], thresholds: &LearnedThresholds) -> Result<()> {
        self.save_tenant(DEFAULT_TENANT_ID, decisions, thresholds)
    }

    /// Load state for a specific tenant.
    pub fn load_tenant(&self, tenant_id: &str) -> Result<(Vec<AgentDecision>, LearnedThresholds)> {
        let path = Self::tenant_path(tenant_id);
        if !path.exists() {
            return Ok((Vec::new(), LearnedThresholds::default()));
        }

        let encoded = std::fs::read_to_string(&path)
            .with_context(|| format!("Reading state file for tenant '{}'", tenant_id))?;

        let json_bytes: Vec<u8> = if let Some(b64_part) = encoded.strip_prefix("PLAINTEXT:") {
            B64.decode(b64_part).context("Decoding plaintext state")?
        } else if let Some(key) = self.derive_tenant_key(tenant_id) {
            self.decrypt(&encoded, &key)?
        } else {
            return Err(anyhow!(
                "State file for tenant '{}' is encrypted but SWARM_ENCRYPTION_KEY is not set.",
                tenant_id
            ));
        };

        let snapshot: SwarmStateSnapshot =
            serde_json::from_slice(&json_bytes).context("Deserializing swarm state")?;

        info!(
            "SwarmPersistenceStore: Loaded tenant '{}' ({} decisions, {} thresholds)",
            tenant_id,
            snapshot.decisions.len(),
            snapshot.thresholds.thresholds.len()
        );

        Ok((snapshot.decisions, snapshot.thresholds))
    }

    /// Load default tenant state (backward compat helper).
    pub fn load(&self) -> Result<(Vec<AgentDecision>, LearnedThresholds)> {
        self.load_tenant(DEFAULT_TENANT_ID)
    }

    /// Wipe state for a specific tenant.
    pub fn wipe_tenant(&self, tenant_id: &str) -> Result<()> {
        let path = Self::tenant_path(tenant_id);
        if path.exists() {
            std::fs::remove_file(&path)?;
            info!(
                "SwarmPersistenceStore: Wiped state for tenant '{}'",
                tenant_id
            );
        }
        Ok(())
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Crypto helpers
    // ─────────────────────────────────────────────────────────────────────────

    fn load_master_key_from_env() -> Result<Option<[u8; 32]>> {
        let raw = match std::env::var("SWARM_ENCRYPTION_KEY") {
            Ok(v) if !v.trim().is_empty() => v,
            _ => return Ok(None),
        };

        let digest = digest::digest(&digest::SHA256, raw.as_bytes());
        let mut key = [0u8; 32];
        key.copy_from_slice(digest.as_ref());
        Ok(Some(key))
    }

    fn encrypt(&self, plaintext: &[u8], key: &[u8; 32]) -> Result<String> {
        let mut nonce_bytes = [0u8; NONCE_LEN];
        self.rng
            .fill(&mut nonce_bytes)
            .map_err(|_| anyhow!("Failed to generate random nonce"))?;

        let unbound = UnboundKey::new(&AES_256_GCM, key)
            .map_err(|_| anyhow!("Failed to create AES-256-GCM key"))?;

        let mut sealing_key = SealingKey::new(unbound, OneShotNonce(nonce_bytes));

        let mut ciphertext = plaintext.to_vec();
        sealing_key
            .seal_in_place_append_tag(Aad::empty(), &mut ciphertext)
            .map_err(|_| anyhow!("AES-GCM encryption failed"))?;

        let mut output = nonce_bytes.to_vec();
        output.extend_from_slice(&ciphertext);

        Ok(B64.encode(&output))
    }

    fn decrypt(&self, encoded: &str, key: &[u8; 32]) -> Result<Vec<u8>> {
        let raw = B64
            .decode(encoded)
            .context("Decoding encrypted state (base64)")?;

        if raw.len() < NONCE_LEN {
            return Err(anyhow!(
                "Encrypted state is too short to contain a valid nonce"
            ));
        }

        let (nonce_slice, ciphertext_and_tag) = raw.split_at(NONCE_LEN);
        let mut nonce_bytes = [0u8; NONCE_LEN];
        nonce_bytes.copy_from_slice(nonce_slice);

        let unbound = UnboundKey::new(&AES_256_GCM, key)
            .map_err(|_| anyhow!("Failed to create AES-256-GCM key for decryption"))?;

        let mut opening_key = OpeningKey::new(unbound, OneShotNonce(nonce_bytes));

        let mut ciphertext = ciphertext_and_tag.to_vec();
        let plaintext = opening_key
            .open_in_place(Aad::empty(), &mut ciphertext)
            .map_err(|_| anyhow!("AES-GCM decryption failed – key mismatch or corrupt data"))?;

        Ok(plaintext.to_vec())
    }
}
