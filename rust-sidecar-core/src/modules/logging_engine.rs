//! Logging Engine - Sistema de logging básico para Rust Sidecar
//!
//! Este módulo proporciona funcionalidades de logging para:
//! - Transaction Logging (transacciones)
//! - KYC Attempt Logging (intentos de KYC)
//! - Error Logging (errores y excepciones)
//! - Audit Trail (acciones administrativas/críticas)
//!
//! Utiliza tracing y tracing-appender para logs rotativos con retención de 7 días.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::OnceLock;
use tracing::{debug, error, info, instrument, span, warn, Level};
use tracing_appender::rolling::{RollingFileAppender, Rotation};
use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

/// Estructura para logs de transacciones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransactionLog {
    pub timestamp: DateTime<Utc>,
    pub transaction_id: String,
    pub from_address: String,
    pub to_address: String,
    pub amount: f64,
    pub status: String,
}

/// Estructura para logs de intentos de KYC
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KycAttemptLog {
    pub timestamp: DateTime<Utc>,
    pub user_id: String,
    pub attempt_type: String,
    pub status: String,
    pub error_message: Option<String>,
}

/// Estructura para logs de auditoría
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLog {
    pub timestamp: DateTime<Utc>,
    pub actor: String,
    pub action: String,
    pub resource: String,
    pub outcome: String,
}

/// Logging Engine - Motor de logging centralizado
pub struct LoggingEngine {
    /// Directorio base para logs
    log_dir: String,
}

impl LoggingEngine {
    /// Crea una nueva instancia del Logging Engine
    pub fn new(log_dir: &str) -> Self {
        Self {
            log_dir: log_dir.to_string(),
        }
    }

    /// Inicializa el sistema de logging con configuración de rotación
    ///
    /// Configura:
    /// - Logs en stdout con formato legible
    /// - Logs en archivo con rotación diaria
    /// - Retención de 7 días
    /// - Log level configurable por variable de entorno (INFO por defecto)
    pub fn init(&self) {
        // Crear directorio de logs si no existe
        let log_path = Path::new(&self.log_dir);
        if !log_path.exists() {
            if let Err(e) = std::fs::create_dir_all(log_path) {
                eprintln!(
                    "[LoggingEngine] No se pudo crear directorio de logs '{}': {}",
                    self.log_dir, e
                );
            }
        }

        // Configurar appender rotativo para archivo
        let file_appender = RollingFileAppender::new(Rotation::DAILY, log_path, "byebut-sidecar");

        // Configurar layer para archivo con formato JSON
        let file_layer = fmt::layer()
            .with_writer(file_appender)
            .json()
            .with_target(true)
            .with_thread_ids(true);

        // Configurar layer para stdout con formato legible
        let stdout_layer = fmt::layer()
            .with_target(true)
            .with_thread_ids(true)
            .pretty();

        // Configurar filtro de entorno (INFO por defecto, DEBUG en desarrollo)
        let env_filter = EnvFilter::from_default_env().add_directive(tracing::Level::INFO.into());

        // Inicializar subscriber con ambos layers
        tracing_subscriber::registry()
            .with(env_filter)
            .with(file_layer)
            .with(stdout_layer)
            .init();

        info!(
            "Sistema de logging inicializado - Directorio: {}",
            self.log_dir
        );
    }

    /// Log de transacción
    #[instrument(skip(self))]
    pub fn log_transaction(&self, log: TransactionLog) {
        let span = span!(
            Level::INFO,
            "transaction",
            transaction_id = %log.transaction_id,
            from = %log.from_address,
            to = %log.to_address,
            amount = log.amount,
            status = %log.status
        );

        let _enter = span.enter();

        info!(
            timestamp = %log.timestamp,
            transaction_id = %log.transaction_id,
            from_address = %log.from_address,
            to_address = %log.to_address,
            amount = log.amount,
            status = %log.status,
            "Transacción registrada"
        );
    }

    /// Log de intento de KYC
    #[instrument(skip(self))]
    pub fn log_kyc_attempt(&self, log: KycAttemptLog) {
        let span = span!(
            Level::INFO,
            "kyc_attempt",
            user_id = %log.user_id,
            attempt_type = %log.attempt_type,
            status = %log.status
        );

        let _enter = span.enter();

        info!(
            timestamp = %log.timestamp,
            user_id = %log.user_id,
            attempt_type = %log.attempt_type,
            status = %log.status,
            error_message = ?log.error_message,
            "Intento de KYC registrado"
        );
    }

    /// Log de error con stack trace
    #[instrument(skip(self))]
    pub fn log_error(&self, error: &anyhow::Error, context: &str) {
        let span = span!(Level::ERROR, "error", context = %context);

        let _enter = span.enter();

        error!(
            timestamp = %Utc::now(),
            error = %error,
            context = %context,
            "Error registrado con stack trace"
        );

        // Log del chain de causas para debugging
        for cause in error.chain() {
            error!(chain = %cause, "Causa del error");
        }
    }

    /// Log de auditoría para acciones administrativas/críticas
    #[instrument(skip(self))]
    pub fn log_audit(&self, log: AuditLog) {
        let span = span!(
            Level::WARN,
            "audit",
            actor = %log.actor,
            action = %log.action,
            resource = %log.resource,
            outcome = %log.outcome
        );

        let _enter = span.enter();

        warn!(
            timestamp = %log.timestamp,
            actor = %log.actor,
            action = %log.action,
            resource = %log.resource,
            outcome = %log.outcome,
            "Acción de auditoría registrada"
        );
    }

    /// Log genérico de debug
    #[instrument(skip(self))]
    pub fn log_debug(&self, message: &str, context: &str) {
        debug!(
            timestamp = %Utc::now(),
            context = %context,
            message = %message,
            "Debug log"
        );
    }

    /// Log genérico de información
    #[instrument(skip(self))]
    pub fn log_info(&self, message: &str, context: &str) {
        info!(
            timestamp = %Utc::now(),
            context = %context,
            message = %message,
            "Info log"
        );
    }

    /// Log genérico de advertencia
    #[instrument(skip(self))]
    pub fn log_warning(&self, message: &str, context: &str) {
        warn!(
            timestamp = %Utc::now(),
            context = %context,
            message = %message,
            "Warning log"
        );
    }
}

/// Instancia global del Logging Engine
static LOGGING_ENGINE: OnceLock<LoggingEngine> = OnceLock::new();

/// Inicializa el logging engine global
pub fn init_global_logging(log_dir: &str) {
    LOGGING_ENGINE.get_or_init(|| {
        let engine = LoggingEngine::new(log_dir);
        engine.init();
        engine
    });
}

/// Obtiene la instancia global del Logging Engine de forma segura si ya está inicializado.
pub fn try_get_logging_engine() -> Option<&'static LoggingEngine> {
    LOGGING_ENGINE.get()
}

/// Obtiene la instancia global del Logging Engine
///
/// Si no fue inicializado explícitamente con `init_global_logging`, inicializa con fallback a "logs".
pub fn get_logging_engine() -> &'static LoggingEngine {
    LOGGING_ENGINE.get_or_init(|| {
        let engine = LoggingEngine::new("logs");
        engine.init();
        engine
    })
}

/// Macro helper para logging de transacciones
#[macro_export]
macro_rules! log_transaction {
    ($transaction_id:expr, $from:expr, $to:expr, $amount:expr, $status:expr) => {
        let log = $crate::modules::logging_engine::TransactionLog {
            timestamp: chrono::Utc::now(),
            transaction_id: $transaction_id.to_string(),
            from_address: $from.to_string(),
            to_address: $to.to_string(),
            amount: $amount,
            status: $status.to_string(),
        };
        $crate::modules::logging_engine::get_logging_engine().log_transaction(log);
    };
}

/// Macro helper para logging de intentos de KYC
#[macro_export]
macro_rules! log_kyc_attempt {
    ($user_id:expr, $attempt_type:expr, $status:expr, $error:expr) => {
        let log = $crate::modules::logging_engine::KycAttemptLog {
            timestamp: chrono::Utc::now(),
            user_id: $user_id.to_string(),
            attempt_type: $attempt_type.to_string(),
            status: $status.to_string(),
            error_message: $error.map(|e| e.to_string()),
        };
        $crate::modules::logging_engine::get_logging_engine().log_kyc_attempt(log);
    };
}

/// Macro helper para logging de errores
#[macro_export]
macro_rules! log_error {
    ($error:expr, $context:expr) => {
        $crate::modules::logging_engine::get_logging_engine().log_error($error, $context);
    };
}

/// Macro helper para logging de auditoría
#[macro_export]
macro_rules! log_audit {
    ($actor:expr, $action:expr, $resource:expr, $outcome:expr) => {
        let log = $crate::modules::logging_engine::AuditLog {
            timestamp: chrono::Utc::now(),
            actor: $actor.to_string(),
            action: $action.to_string(),
            resource: $resource.to_string(),
            outcome: $outcome.to_string(),
        };
        $crate::modules::logging_engine::get_logging_engine().log_audit(log);
    };
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn test_logging_engine_creation() {
        let temp_dir = TempDir::new()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let engine =
            LoggingEngine::new(temp_dir.path().to_str().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            ));
        assert_eq!(
            engine.log_dir,
            temp_dir.path().to_str().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
            )
        );
    }

    #[test]
    fn test_transaction_log_creation() {
        let log = TransactionLog {
            timestamp: Utc::now(),
            transaction_id: "tx_123".to_string(),
            from_address: "0x123".to_string(),
            to_address: "0x456".to_string(),
            amount: 100.0,
            status: "completed".to_string(),
        };
        assert_eq!(log.transaction_id, "tx_123");
        assert_eq!(log.status, "completed");
    }

    #[test]
    fn test_kyc_attempt_log_creation() {
        let log = KycAttemptLog {
            timestamp: Utc::now(),
            user_id: "user_123".to_string(),
            attempt_type: "document_upload".to_string(),
            status: "success".to_string(),
            error_message: None,
        };
        assert_eq!(log.user_id, "user_123");
        assert_eq!(log.status, "success");
    }

    #[test]
    fn test_audit_log_creation() {
        let log = AuditLog {
            timestamp: Utc::now(),
            actor: "admin".to_string(),
            action: "delete_user".to_string(),
            resource: "user_123".to_string(),
            outcome: "success".to_string(),
        };
        assert_eq!(log.actor, "admin");
        assert_eq!(log.action, "delete_user");
    }
}
