use anyhow::Result;
use tracing::{info, error, warn};
use std::path::PathBuf;
use std::time::Duration;

use crate::crypto::CryptoService;
use crate::state::{AgentState, EnforcementStatus};
use crate::comm::CommService;

/// Registrar nuevo dispositivo
pub async fn register() -> Result<()> {
    info!("Starting device registration");
    
    // Obtener configuración
    let backend_url = std::env::var("BYEBUT_BACKEND_URL")
        .unwrap_or_else(|_| "http://localhost:3001".to_string());
    
    let device_name = hostname::get()
        .unwrap_or_else(|_| "Unknown Device".to_string())
        .to_string_lossy()
        .to_string();
    
    let platform = std::env::consts::OS.to_string();
    
    // Inicializar servicios
    let crypto = CryptoService::new();
    let comm = CommService::new(backend_url, crypto);
    
    // Registrar con backend
    let register_response = comm.register(device_name, platform).await?;
    
    // Crear estado inicial
    let mut state = AgentState::new(backend_url);
    state.mark_registered(
        register_response.device_id.clone(),
        register_response.device_token.clone(),
        register_response.registration_code.clone(),
    );
    
    // Guardar estado cifrado
    let state_path = AgentState::default_state_path()?;
    let crypto_service = CryptoService::new();
    state.save_encrypted(&crypto_service, &state_path)?;
    
    info!("Registration completed successfully");
    info!("Device ID: {}", register_response.device_id);
    info!("Registration Code: {}", register_response.registration_code);
    info!("Use this code in the parent dashboard to link this device");
    
    Ok(())
}

/// Ejecutar el agente (loop principal)
pub async fn run() -> Result<()> {
    info!("Starting ByeBut Device Agent");
    
    // Cargar estado existente
    let state_path = AgentState::default_state_path()?;
    let crypto = CryptoService::new();
    let mut state = AgentState::load_encrypted(&crypto, &state_path)?;
    
    if state.device_id.is_empty() {
        error!("Device not registered. Run 'byebut-agent register' first.");
        return Err(anyhow::anyhow!("Device not registered"));
    }
    
    info!("Device ID: {}", state.device_id);
    info!("Linked: {}", state.is_linked);
    
    // Inicializar servicios
    let comm = CommService::new(state.backend_url.clone(), crypto);
    
    // Loop principal
    let heartbeat_interval = Duration::from_secs(15);
    
    loop {
        // Enviar heartbeat
        match comm.heartbeat(&state).await {
            Ok(response) => {
                state.update_heartbeat();
                
                // Procesar comandos del backend
                for command in response.commands {
                    info!("Received command: {} ({})", command.id, command.command_type);
                    
                    // TODO [2026-10-11][devin]: Implementar procesamiento de comandos (BLOCK_NETWORK, UNBLOCK_NETWORK, UPDATE_POLICY)
                    // match command.command_type.as_str() {
                    //     "BLOCK_NETWORK" => { /* ... */ }
                    //     "UNBLOCK_NETWORK" => { /* ... */ }
                    //     "UPDATE_POLICY" => { /* ... */ }
                    //     _ => warn!("Unknown command type: {}", command.command_type),
                    // }
                    
                    // Enviar acknowledgment
                    if let Err(e) = comm.ack_command(&state.device_token, &state.device_id, &command.id, serde_json::json!({"status": "success"})).await {
                        error!("Failed to ack command {}: {}", command.id, e);
                    }
                }
                
                // Actualizar estado y guardar
                state.save_encrypted(&crypto, &state_path)?;
            }
            Err(e) => {
                error!("Heartbeat failed: {}", e);
                // TODO [2026-10-11][devin]: Implementar lógica de fail-closed en heartbeat
            }
        }
        
        // Esperar antes del próximo heartbeat
        tokio::time::sleep(heartbeat_interval).await;
    }
}

/// Mostrar estado actual del agente
pub async fn status() -> Result<()> {
    info!("Getting agent status");
    
    let state_path = AgentState::default_state_path()?;
    
    if !state_path.exists() {
        println!("Device not registered. Run 'byebut-agent register' first.");
        return Ok(());
    }
    
    let crypto = CryptoService::new();
    let state = AgentState::load_encrypted(&crypto, &state_path)?;
    
    println!("=== ByeBut Device Agent Status ===");
    println!("Device ID: {}", state.device_id);
    println!("Registration Code: {}", state.registration_code);
    println!("Linked: {}", state.is_linked);
    println!("Enforcement Status: {:?}", state.enforcement_status);
    println!("Backend URL: {}", state.backend_url);
    println!("Agent Version: {}", state.agent_version);
    
    if let Some(last_heartbeat) = state.last_heartbeat_at {
        let last_heartbeat_dt = chrono::DateTime::from_timestamp(last_heartbeat, 0)
            .unwrap_or_else(|_| chrono::Utc::now());
        println!("Last Heartbeat: {}", last_heartbeat_dt.format("%Y-%m-%d %H:%M:%S UTC"));
    }
    
    if let Some(policy) = state.current_policy {
        println!("=== Current Policy ===");
        println!("Policy ID: {}", policy.id);
        println!("Block All Network: {}", policy.block_all_network);
        println!("Blocked Domains: {} domains", policy.blocked_domains.len());
        println!("Blocked Apps: {} apps", policy.blocked_apps.len());
    }
    
    Ok(())
}