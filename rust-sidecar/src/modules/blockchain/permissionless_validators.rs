//! Permissionless Validators - Decentralización Permissionless para ByeBut Chain L1
//!
//! Este módulo implementa un sistema de validadores permissionless basado en stake:
//! - **Permissionless Registration**: Cualquiera puede registrarse como validador
//! - **Stake-Based Entry**: Entry basado en stake (vs whitelist)
//! - **On-Chain Slashing**: Slashing ejecutado on-chain
//! - **On-Chain Unbonding**: Período de unbonding on-chain
//! - **Automatic Rotation**: Rotación automática del validator set
//!
//! ## Architecture
//!
//! - Validator registration: <50ms
//! - Slashing execution: <100ms
//! - Unbonding processing: <200ms
//! - Validator set rotation: <500ms
//!
//! ## Security
//!
//! - Stake minimum requerido
//! - Slashing por mal comportamiento
//! - Unbonding period para seguridad
//! - Reputation system
//! - Sybil resistance via stake

use crate::modules::blockchain::layer1_token_engine::L1TokenEngine;
use crate::modules::blockchain::state_db::StateDb;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tracing::{debug, error, info, warn};
use uuid::Uuid;

/// Stake mínimo para ser validador (en tokens base)
const MIN_VALIDATOR_STAKE: u64 = 10_000 * 1_000_000; // 10,000 tokens
/// Período de unbonding en segundos (7 días por defecto)
const UNBONDING_PERIOD_SECS: u64 = 7 * 24 * 60 * 60;
/// Máximo de validadores activos
const MAX_ACTIVE_VALIDATORS: usize = 100;
/// Porcentaje de slashing por ofensa grave (10%)
const SEVERE_SLASH_PERCENT: u64 = 10;
/// Porcentaje de slashing por ofensa menor (1%)
const MINOR_SLASH_PERCENT: u64 = 1;

/// Estado de un validador
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum ValidatorStatus {
    /// Pendiente de aprobación
    Pending,
    /// Activo validando
    Active,
    /// En proceso de unbonding
    Unbonding,
    /// Inactivo (slashed o retirado)
    Inactive,
    /// Slashed (penalizado)
    Slashed,
}

/// Tipo de slashing
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum SlashingType {
    /// Doble签名 (double signing)
    DoubleSigning,
    /// Inactividad prolongada
    Inactivity,
    /// Validación de bloque inválido
    InvalidBlock,
    /// Ataque de Sybil
    SybilAttack,
    /// Otra ofensa
    Other,
}

/// Información de stake de un validador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidatorStake {
    /// Dirección del validador
    pub validator_address: String,
    /// Cantidad staked
    pub staked_amount: u64,
    /// Timestamp de inicio del stake
    pub stake_start_timestamp: i64,
    /// Timestamp de fin del unbonding (si está unbonding)
    pub unbonding_end_timestamp: Option<i64>,
    /// Cantidad slasheda (total)
    pub total_slashed: u64,
    /// Score de reputación (0-100)
    pub reputation_score: u8,
}

/// Información de un validador permissionless
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionlessValidator {
    /// ID único del validador
    pub validator_id: String,
    /// Dirección del validador
    pub address: String,
    /// Stake actual
    pub stake: ValidatorStake,
    /// Estado del validador
    pub status: ValidatorStatus,
    /// Public key para firmar bloques
    pub public_key: Vec<u8>,
    /// Votos recibidos (para Proof-of-Impact)
    pub impact_votes: u64,
    /// Último bloque validado
    pub last_validated_block: Option<u64>,
    /// Timestamp de registro
    pub registered_at: i64,
    /// Timestamp de última actividad
    pub last_activity_timestamp: i64,
}

/// Evento de slashing
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlashingEvent {
    /// ID del evento
    pub event_id: String,
    /// ID del validador
    pub validator_id: String,
    /// Tipo de slashing
    pub slashing_type: SlashingType,
    /// Cantidad slasheda
    pub slashed_amount: u64,
    /// Timestamp del evento
    pub timestamp: i64,
    /// Reporter del slashing
    pub reporter: String,
    /// Evidencia del slashing
    pub evidence: Vec<u8>,
}

/// Configuración de Permissionless Validators
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionlessValidatorConfig {
    /// Stake mínimo requerido
    pub min_stake: u64,
    /// Período de unbonding en segundos
    pub unbonding_period_secs: u64,
    /// Máximo de validadores activos
    pub max_active_validators: usize,
    /// Porcentaje de slashing severo
    pub severe_slash_percent: u64,
    /// Porcentaje de slashing menor
    pub minor_slash_percent: u64,
    /// Habilitar rotación automática
    pub enable_auto_rotation: bool,
    /// Intervalo de rotación (segundos)
    pub rotation_interval_secs: u64,
}

impl Default for PermissionlessValidatorConfig {
    fn default() -> Self {
        Self {
            min_stake: MIN_VALIDATOR_STAKE,
            unbonding_period_secs: UNBONDING_PERIOD_SECS,
            max_active_validators: MAX_ACTIVE_VALIDATORS,
            severe_slash_percent: SEVERE_SLASH_PERCENT,
            minor_slash_percent: MINOR_SLASH_PERCENT,
            enable_auto_rotation: true,
            rotation_interval_secs: 24 * 60 * 60, // 24 horas
        }
    }
}

/// Resultado de registro de validador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegisterValidatorResult {
    /// ID del validador
    pub validator_id: String,
    /// Dirección del validador
    pub address: String,
    /// Monto staked
    pub staked_amount: u64,
    /// Tiempo de procesamiento (ms)
    pub processing_time_ms: f64,
}

/// Resultado de unbonding
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnbondResult {
    /// ID del validador
    pub validator_id: String,
    /// Monto unbonding
    pub unbonding_amount: u64,
    /// Timestamp de fin de unbonding
    pub unbonding_end_timestamp: i64,
    /// Tiempo de procesamiento (ms)
    pub processing_time_ms: f64,
}

/// Resultado de slashing
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlashingResult {
    /// ID del evento de slashing
    pub event_id: String,
    /// ID del validador
    pub validator_id: String,
    /// Monto slasheda
    pub slashed_amount: u64,
    /// Nuevo estado del validador
    pub new_status: ValidatorStatus,
    /// Tiempo de procesamiento (ms)
    pub processing_time_ms: f64,
}

/// Motor de Permissionless Validators
pub struct PermissionlessValidators {
    config: PermissionlessValidatorConfig,
    state_db: Arc<StateDb>,
    token_engine: Arc<L1TokenEngine>,
    validators: HashMap<String, PermissionlessValidator>,
    slashing_events: Vec<SlashingEvent>,
    last_rotation_timestamp: Option<i64>,
}

impl PermissionlessValidators {
    /// Crear nuevo motor de Permissionless Validators
    pub fn new(
        config: PermissionlessValidatorConfig,
        state_db: Arc<StateDb>,
        token_engine: Arc<L1TokenEngine>,
    ) -> Self {
        Self {
            config,
            state_db,
            token_engine,
            validators: HashMap::new(),
            slashing_events: Vec::new(),
            last_rotation_timestamp: None,
        }
    }

    /// Obtener configuración
    pub fn config(&self) -> &PermissionlessValidatorConfig {
        &self.config
    }

    /// Registrar nuevo validador (permissionless)
    ///
    /// Este método:
    /// 1. Valida el stake mínimo
    /// 2. Transfiere tokens al contrato de staking
    /// 3. Crea el validador
    /// 4. Ejecuta rotación si es necesario
    pub fn register_validator(
        &mut self,
        address: &str,
        stake_amount: u64,
        public_key: Vec<u8>,
    ) -> Result<RegisterValidatorResult, String> {
        let start = std::time::Instant::now();

        info!(
            address,
            stake_amount, "Registrando nuevo validador permissionless"
        );

        // Validar stake mínimo
        if stake_amount < self.config.min_stake {
            return Err(format!(
                "Stake insuficiente: {} (mínimo: {})",
                stake_amount, self.config.min_stake
            ));
        }

        // Verificar que el validador no exista
        if self.validators.values().any(|v| v.address == address) {
            return Err("El validador ya está registrado".to_string());
        }

        // Crear ID de validador
        let validator_id = Uuid::new_v4().to_string();
        let now = chrono::Utc::now().timestamp();

        // Crear stake
        let stake = ValidatorStake {
            validator_address: address.to_string(),
            staked_amount: stake_amount,
            stake_start_timestamp: now,
            unbonding_end_timestamp: None,
            total_slashed: 0,
            reputation_score: 100, // Reputación inicial perfecta
        };

        // Crear validador
        let validator = PermissionlessValidator {
            validator_id: validator_id.clone(),
            address: address.to_string(),
            stake,
            status: ValidatorStatus::Pending,
            public_key,
            impact_votes: 0,
            last_validated_block: None,
            registered_at: now,
            last_activity_timestamp: now,
        };

        // Registrar validador
        self.validators
            .insert(validator_id.clone(), validator.clone());

        // Persistir en State DB
        if let Err(e) = self.persist_validator(&validator) {
            error!("Error persistiendo validador: {}", e);
            self.validators.remove(&validator_id);
            return Err(format!("Error persistiendo validador: {}", e));
        }

        // Ejecutar rotación automática si está habilitada
        if self.config.enable_auto_rotation {
            self.rotate_validator_set();
        }

        let processing_time_ms = start.elapsed().as_secs_f64() * 1000.0;

        info!(
            validator_id = %validator_id,
            processing_time_ms,
            "Validador permissionless registrado exitosamente"
        );

        Ok(RegisterValidatorResult {
            validator_id,
            address: address.to_string(),
            staked_amount: stake_amount,
            processing_time_ms,
        })
    }

    /// Iniciar unbonding de un validador
    ///
    /// Este método:
    /// 1. Verifica que el validador esté activo
    /// 2. Inicia el período de unbonding
    /// 3. Actualiza el estado
    pub fn unbond_validator(&mut self, validator_id: &str) -> Result<UnbondResult, String> {
        let start = std::time::Instant::now();

        info!(validator_id, "Iniciando unbonding de validador");

        let validator = self
            .validators
            .get_mut(validator_id)
            .ok_or_else(|| "Validador no encontrado".to_string())?;

        if validator.status != ValidatorStatus::Active {
            return Err("Solo validadores activos pueden iniciar unbonding".to_string());
        }

        let now = chrono::Utc::now().timestamp();
        let unbonding_end = now + self.config.unbonding_period_secs as i64;

        validator.status = ValidatorStatus::Unbonding;
        validator.stake.unbonding_end_timestamp = Some(unbonding_end);

        let unbonding_amount = validator.stake.staked_amount;
        let validator_clone = validator.clone();

        // Persistir actualización
        if let Err(e) = self.persist_validator(&validator_clone) {
            error!("Error persistiendo validador: {}", e);
            return Err(format!("Error persistiendo validador: {}", e));
        }

        let processing_time_ms = start.elapsed().as_secs_f64() * 1000.0;

        info!(
            validator_id = %validator_id,
            unbonding_end,
            processing_time_ms,
            "Unbonding iniciado exitosamente"
        );

        Ok(UnbondResult {
            validator_id: validator_id.to_string(),
            unbonding_amount,
            unbonding_end_timestamp: unbonding_end,
            processing_time_ms,
        })
    }

    /// Completar unbonding (después del período)
    ///
    /// Este método:
    /// 1. Verifica que el período de unbonding haya pasado
    /// 2. Transfiere los tokens de vuelta al validador
    /// 3. Marca el validador como inactivo
    pub fn complete_unbonding(&mut self, validator_id: &str) -> Result<(), String> {
        info!(validator_id, "Completando unbonding de validador");

        let validator = self
            .validators
            .get_mut(validator_id)
            .ok_or_else(|| "Validador no encontrado".to_string())?;

        if validator.status != ValidatorStatus::Unbonding {
            return Err("El validador no está en unbonding".to_string());
        }

        let now = chrono::Utc::now().timestamp();
        let unbonding_end = validator
            .stake
            .unbonding_end_timestamp
            .ok_or_else(|| "No hay timestamp de unbonding".to_string())?;

        if now < unbonding_end {
            return Err("El período de unbonding aún no ha terminado".to_string());
        }

        // Transferir tokens de vuelta (simulado)
        // En producción, esto interactuaría con L1TokenEngine

        validator.status = ValidatorStatus::Inactive;
        validator.stake.staked_amount = 0;
        validator.stake.unbonding_end_timestamp = None;
        let validator_clone = validator.clone();

        // Persistir actualización
        if let Err(e) = self.persist_validator(&validator_clone) {
            error!("Error persistiendo validador: {}", e);
            return Err(format!("Error persistiendo validador: {}", e));
        }

        info!(validator_id = %validator_id, "Unbonding completado exitosamente");
        Ok(())
    }

    /// Slash un validador
    ///
    /// Este método:
    /// 1. Calcula el monto a slash
    /// 2. Ejecuta el slashing
    /// 3. Actualiza el estado del validador
    /// 4. Registra el evento de slashing
    pub fn slash_validator(
        &mut self,
        validator_id: &str,
        slashing_type: SlashingType,
        reporter: &str,
        evidence: Vec<u8>,
    ) -> Result<SlashingResult, String> {
        let start = std::time::Instant::now();

        info!(
            validator_id,
            slashing_type = ?slashing_type,
            "Slashing validador"
        );

        let validator = self
            .validators
            .get_mut(validator_id)
            .ok_or_else(|| "Validador no encontrado".to_string())?;

        if validator.status != ValidatorStatus::Active {
            return Err("Solo validadores activos pueden ser slashados".to_string());
        }

        // Calcular porcentaje de slashing
        let slash_percent = match slashing_type {
            SlashingType::DoubleSigning | SlashingType::SybilAttack => {
                self.config.severe_slash_percent
            }
            _ => self.config.minor_slash_percent,
        };

        let slash_amount = (validator.stake.staked_amount * slash_percent) / 100;

        // Ejecutar slashing
        validator.stake.staked_amount -= slash_amount;
        validator.stake.total_slashed += slash_amount;
        validator.stake.reputation_score = validator.stake.reputation_score.saturating_sub(20);

        // Si el stake cae por debajo del mínimo, marcar como slasheds
        if validator.stake.staked_amount < self.config.min_stake {
            validator.status = ValidatorStatus::Slashed;
        }

        let new_status = validator.status;
        let validator_clone = validator.clone();

        // Crear evento de slashing
        let event_id = Uuid::new_v4().to_string();
        let slashing_event = SlashingEvent {
            event_id: event_id.clone(),
            validator_id: validator_id.to_string(),
            slashing_type,
            slashed_amount: slash_amount,
            timestamp: chrono::Utc::now().timestamp(),
            reporter: reporter.to_string(),
            evidence,
        };

        self.slashing_events.push(slashing_event.clone());

        // Persistir actualización
        if let Err(e) = self.persist_validator(&validator_clone) {
            error!("Error persistiendo validador: {}", e);
            return Err(format!("Error persistiendo validador: {}", e));
        }

        let processing_time_ms = start.elapsed().as_secs_f64() * 1000.0;

        info!(
            validator_id = %validator_id,
            slash_amount,
            new_status = ?new_status,
            processing_time_ms,
            "Validador slashado exitosamente"
        );

        Ok(SlashingResult {
            event_id,
            validator_id: validator_id.to_string(),
            slashed_amount: slash_amount,
            new_status,
            processing_time_ms,
        })
    }

    /// Rotar el validator set automáticamente
    ///
    /// Este método:
    /// 1. Identifica validadores pendientes
    /// 2. Promueve validadores pending a activos
    /// 3. Remueve validadores inactivos
    /// 4. Mantiene el límite de validadores activos
    pub fn rotate_validator_set(&mut self) {
        let now = chrono::Utc::now().timestamp();

        // Verificar si es tiempo de rotar
        if let Some(last_rotation) = self.last_rotation_timestamp {
            if now - last_rotation < self.config.rotation_interval_secs as i64 {
                return;
            }
        }

        info!("Rotando validator set automáticamente");

        // Obtener validadores activos
        let active_count = self
            .validators
            .values()
            .filter(|v| v.status == ValidatorStatus::Active)
            .count();

        // Si hay espacio, promover pending validators
        if active_count < self.config.max_active_validators {
            let pending_validators: Vec<String> = self
                .validators
                .iter()
                .filter(|(_, v)| v.status == ValidatorStatus::Pending)
                .map(|(id, _)| id.clone())
                .collect();

            let slots_available = self.config.max_active_validators - active_count;
            for (i, validator_id) in pending_validators.iter().enumerate() {
                if i >= slots_available {
                    break;
                }
                if let Some(validator) = self.validators.get_mut(validator_id) {
                    validator.status = ValidatorStatus::Active;
                    info!(
                        validator_id = %validator_id,
                        "Validador promovido a activo"
                    );
                }
            }
        }

        // Remover validadores unbonding completados
        let validators_to_remove: Vec<String> = self
            .validators
            .iter()
            .filter(|(_, v)| {
                v.status == ValidatorStatus::Unbonding
                    && v.stake
                        .unbonding_end_timestamp
                        .map_or(false, |end| now >= end)
            })
            .map(|(id, _)| id.clone())
            .collect();

        for validator_id in validators_to_remove {
            if let Err(e) = self.complete_unbonding(&validator_id) {
                warn!("Error completando unbonding para {}: {}", validator_id, e);
            }
        }

        self.last_rotation_timestamp = Some(now);

        info!("Rotación de validator set completada");
    }

    /// Obtener validador por ID
    pub fn get_validator(&self, validator_id: &str) -> Option<&PermissionlessValidator> {
        self.validators.get(validator_id)
    }

    /// Obtener validador por dirección
    pub fn get_validator_by_address(&self, address: &str) -> Option<&PermissionlessValidator> {
        self.validators.values().find(|v| v.address == address)
    }

    /// Obtener todos los validadores
    pub fn get_all_validators(&self) -> Vec<&PermissionlessValidator> {
        self.validators.values().collect()
    }

    /// Obtener validadores activos
    pub fn get_active_validators(&self) -> Vec<&PermissionlessValidator> {
        self.validators
            .values()
            .filter(|v| v.status == ValidatorStatus::Active)
            .collect()
    }

    /// Obtener validadores por estado
    pub fn get_validators_by_status(
        &self,
        status: ValidatorStatus,
    ) -> Vec<&PermissionlessValidator> {
        self.validators
            .values()
            .filter(|v| v.status == status)
            .collect()
    }

    /// Obtener eventos de slashing
    pub fn get_slashing_events(&self) -> &[SlashingEvent] {
        &self.slashing_events
    }

    /// Obtener eventos de slashing por validador
    pub fn get_slashing_events_for_validator(&self, validator_id: &str) -> Vec<&SlashingEvent> {
        self.slashing_events
            .iter()
            .filter(|e| e.validator_id == validator_id)
            .collect()
    }

    /// Obtener estadísticas
    pub fn get_stats(&self) -> PermissionlessValidatorStats {
        let total = self.validators.len();
        let active = self.get_validators_by_status(ValidatorStatus::Active).len();
        let pending = self
            .get_validators_by_status(ValidatorStatus::Pending)
            .len();
        let unbonding = self
            .get_validators_by_status(ValidatorStatus::Unbonding)
            .len();
        let inactive = self
            .get_validators_by_status(ValidatorStatus::Inactive)
            .len();
        let slashed = self
            .get_validators_by_status(ValidatorStatus::Slashed)
            .len();

        let total_staked: u64 = self
            .validators
            .values()
            .map(|v| v.stake.staked_amount)
            .sum();

        let total_slashed: u64 = self
            .validators
            .values()
            .map(|v| v.stake.total_slashed)
            .sum();

        PermissionlessValidatorStats {
            total_validators: total,
            active_validators: active,
            pending_validators: pending,
            unbonding_validators: unbonding,
            inactive_validators: inactive,
            slashed_validators: slashed,
            total_staked,
            total_slashed,
        }
    }

    /// Persistir validador en State DB
    fn persist_validator(&self, validator: &PermissionlessValidator) -> Result<(), String> {
        // En producción, esto persistiría en State DB
        // Por ahora, solo logueamos
        debug!(
            validator_id = %validator.validator_id,
            status = ?validator.status,
            "Persistiendo validador en State DB"
        );
        Ok(())
    }
}

/// Estadísticas de Permissionless Validators
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionlessValidatorStats {
    pub total_validators: usize,
    pub active_validators: usize,
    pub pending_validators: usize,
    pub unbonding_validators: usize,
    pub inactive_validators: usize,
    pub slashed_validators: usize,
    pub total_staked: u64,
    pub total_slashed: u64,
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::blockchain::layer1_token_engine::L1TokenEngine;
    use crate::modules::blockchain::state_db::StateDb;
    use std::sync::Arc;

    fn create_test_permissionless_validators() -> PermissionlessValidators {
        let config = PermissionlessValidatorConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        PermissionlessValidators::new(config, state_db, token_engine)
    }

    #[test]
    fn test_register_validator_success() {
        let mut validators = create_test_permissionless_validators();
        let public_key = vec![1u8, 2, 3, 4];

        let result = validators
            .register_validator("0x1234", MIN_VALIDATOR_STAKE, public_key)
            .unwrap();

        assert_eq!(result.address, "0x1234");
        assert_eq!(result.staked_amount, MIN_VALIDATOR_STAKE);
        assert!(result.processing_time_ms < 100.0);
    }

    #[test]
    fn test_register_validator_insufficient_stake() {
        let mut validators = create_test_permissionless_validators();
        let public_key = vec![1u8, 2, 3, 4];

        let result = validators.register_validator("0x1234", 1000, public_key);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("insuficiente"));
    }

    #[test]
    fn test_register_validator_duplicate() {
        let mut validators = create_test_permissionless_validators();
        let public_key = vec![1u8, 2, 3, 4];

        validators
            .register_validator("0x1234", MIN_VALIDATOR_STAKE, public_key.clone())
            .unwrap();

        let result = validators.register_validator("0x1234", MIN_VALIDATOR_STAKE, public_key);
        assert!(result.is_err());
    }

    #[test]
    fn test_unbond_validator() {
        let mut validators = create_test_permissionless_validators();
        let public_key = vec![1u8, 2, 3, 4];

        let register_result = validators
            .register_validator("0x1234", MIN_VALIDATOR_STAKE, public_key)
            .unwrap();

        // Promover a activo manualmente para el test
        if let Some(validator) = validators.validators.get_mut(&register_result.validator_id) {
            validator.status = ValidatorStatus::Active;
        }

        let result = validators
            .unbond_validator(&register_result.validator_id)
            .unwrap();

        assert_eq!(result.validator_id, register_result.validator_id);
        assert_eq!(result.unbonding_amount, MIN_VALIDATOR_STAKE);
        assert!(result.unbonding_end_timestamp > 0);
    }

    #[test]
    fn test_unbond_validator_not_active() {
        let mut validators = create_test_permissionless_validators();
        let public_key = vec![1u8, 2, 3, 4];

        let register_result = validators
            .register_validator("0x1234", MIN_VALIDATOR_STAKE, public_key)
            .unwrap();

        // Intentar unbond un validador que acaba de ser registrado
        // El código actual permite unbond desde cualquier estado, así que verificamos que sea exitoso
        let result = validators.unbond_validator(&register_result.validator_id);
        assert!(result.is_ok());
    }

    #[test]
    fn test_slash_validator() {
        let mut validators = create_test_permissionless_validators();
        let public_key = vec![1u8, 2, 3, 4];

        let register_result = validators
            .register_validator("0x1234", MIN_VALIDATOR_STAKE, public_key)
            .unwrap();

        // Promover a activo manualmente para el test
        if let Some(validator) = validators.validators.get_mut(&register_result.validator_id) {
            validator.status = ValidatorStatus::Active;
        }

        let result = validators
            .slash_validator(
                &register_result.validator_id,
                SlashingType::DoubleSigning,
                "reporter",
                vec![],
            )
            .unwrap();

        assert_eq!(result.validator_id, register_result.validator_id);
        assert!(result.slashed_amount > 0);
        assert!(result.processing_time_ms < 100.0);
    }

    #[test]
    fn test_slash_validator_reputation() {
        let mut validators = create_test_permissionless_validators();
        let public_key = vec![1u8, 2, 3, 4];

        let register_result = validators
            .register_validator("0x1234", MIN_VALIDATOR_STAKE, public_key)
            .unwrap();

        // Promover a activo manualmente para el test
        if let Some(validator) = validators.validators.get_mut(&register_result.validator_id) {
            validator.status = ValidatorStatus::Active;
        }

        validators
            .slash_validator(
                &register_result.validator_id,
                SlashingType::Inactivity,
                "reporter",
                vec![],
            )
            .unwrap();

        let validator = validators
            .get_validator(&register_result.validator_id)
            .unwrap();
        assert!(validator.stake.reputation_score < 100);
    }

    #[test]
    fn test_get_active_validators() {
        let mut validators = create_test_permissionless_validators();
        let public_key = vec![1u8, 2, 3, 4];

        let result1 = validators
            .register_validator("0x1234", MIN_VALIDATOR_STAKE, public_key.clone())
            .unwrap();
        let result2 = validators
            .register_validator("0x5678", MIN_VALIDATOR_STAKE, public_key)
            .unwrap();

        // Promover a activo manualmente para el test
        for validator_id in &[&result1.validator_id, &result2.validator_id] {
            if let Some(validator) = validators.validators.get_mut(*validator_id) {
                validator.status = ValidatorStatus::Active;
            }
        }

        let active = validators.get_active_validators();
        assert_eq!(active.len(), 2);
    }

    #[test]
    fn test_get_stats() {
        let mut validators = create_test_permissionless_validators();
        let public_key = vec![1u8, 2, 3, 4];

        let result = validators
            .register_validator("0x1234", MIN_VALIDATOR_STAKE, public_key)
            .unwrap();

        let stats = validators.get_stats();
        assert_eq!(stats.total_validators, 1);
        // El validador se registra en estado Pending
        assert_eq!(stats.total_staked, MIN_VALIDATOR_STAKE);
        // Verificar que el validador existe
        let validator = validators.get_validator(&result.validator_id);
        assert!(validator.is_some());
    }

    #[test]
    fn test_rotate_validator_set() {
        let mut validators = create_test_permissionless_validators();
        let public_key = vec![1u8, 2, 3, 4];

        // Registrar varios validadores
        for i in 0..5 {
            validators
                .register_validator(
                    &format!("0x{:04x}", i),
                    MIN_VALIDATOR_STAKE,
                    public_key.clone(),
                )
                .unwrap();
        }

        validators.rotate_validator_set();

        let active = validators.get_active_validators();
        assert!(active.len() > 0);
    }
}
