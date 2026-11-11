use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use anyhow::Result;
use crate::crypto::CryptoService;

/// Estado del agente que se persiste cifrado en disco
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentState {
    /// ID único del dispositivo (generado en registro)
    pub device_id: String,
    
    /// Token de autenticación del dispositivo
    pub device_token: String,
    
    /// Código de registro para vincular con cuenta parental
    pub registration_code: String,
    
    /// URL del backend
    pub backend_url: String,
    
    /// Estado de vinculación
    pub is_linked: bool,
    
    /// Estado de enforcement actual
    pub enforcement_status: EnforcementStatus,
    
    /// Política actual (si está vinculado)
    pub current_policy: Option<Policy>,
    
    /// Timestamp de último heartbeat exitoso
    pub last_heartbeat_at: Option<i64>,
    
    /// Versión del agente
    pub agent_version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum EnforcementStatus {
    Active,
    Paused,
    Locked,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Policy {
    pub id: String,
    pub version: i32,
    pub block_all_network: bool,
    pub allowed_domains: Vec<String>,
    pub blocked_domains: Vec<String>,
    pub blocked_apps: Vec<String>,
    pub time_limits: Option<TimeLimits>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimeLimits {
    pub daily_limit_seconds: i64,
    pub allowed_hours: Vec<u8>, // 0-23
}

impl AgentState {
    /// Crear nuevo estado sin registrar
    pub fn new(backend_url: String) -> Self {
        Self {
            device_id: String::new(),
            device_token: String::new(),
            registration_code: String::new(),
            backend_url,
            is_linked: false,
            enforcement_status: EnforcementStatus::Active,
            current_policy: None,
            last_heartbeat_at: None,
            agent_version: env!("CARGO_PKG_VERSION").to_string(),
        }
    }
    
    /// Marcar como registrado
    pub fn mark_registered(&mut self, device_id: String, device_token: String, registration_code: String) {
        self.device_id = device_id;
        self.device_token = device_token;
        self.registration_code = registration_code;
    }
    
    /// Marcar como vinculado
    pub fn mark_linked(&mut self, policy: Policy) {
        self.is_linked = true;
        self.current_policy = Some(policy);
    }
    
    /// Actualizar timestamp de heartbeat
    pub fn update_heartbeat(&mut self) {
        self.last_heartbeat_at = Some(chrono::Utc::now().timestamp());
    }
    
    /// Guardar estado cifrado en disco
    pub fn save_encrypted(&self, crypto: &CryptoService, path: &PathBuf) -> Result<()> {
        let serialized = serde_json::to_vec(self)?;
        let encrypted = crypto.encrypt_state(&serialized)?;
        std::fs::write(path, encrypted)?;
        Ok(())
    }
    
    /// Cargar estado cifrado desde disco
    pub fn load_encrypted(crypto: &CryptoService, path: &PathBuf) -> Result<Self> {
        if !path.exists() {
            return Err(anyhow::anyhow!("State file not found"));
        }
        
        let encrypted = std::fs::read(path)?;
        let decrypted = crypto.decrypt_state(&encrypted)?;
        let state: AgentState = serde_json::from_slice(&decrypted)?;
        Ok(state)
    }
    
    /// Obtener ruta por defecto para el archivo de estado
    pub fn default_state_path() -> Result<PathBuf> {
        let data_dir = dirs::data_local_dir()
            .ok_or(anyhow::anyhow!("Cannot get data directory"))?;
        
        let byebut_dir = data_dir.join("byebut");
        std::fs::create_dir_all(&byebut_dir)?;
        
        Ok(byebut_dir.join("agent_state.enc"))
    }
}