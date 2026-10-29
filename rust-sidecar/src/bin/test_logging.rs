//! Test simple para verificar el funcionamiento del Logging Engine

use byebut_sidecar::modules::logging_engine::{
    get_logging_engine, init_global_logging, AuditLog, KycAttemptLog, TransactionLog,
};
use chrono::Utc;

fn main() {
    // Inicializar logging en directorio temporal
    init_global_logging("logs");

    println!("Test del Logging Engine iniciado...");

    // Test 1: Log de transacción
    let tx_log = TransactionLog {
        timestamp: Utc::now(),
        transaction_id: "tx_test_001".to_string(),
        from_address: "0xABC123".to_string(),
        to_address: "0xDEF456".to_string(),
        amount: 100.0,
        status: "completed".to_string(),
    };
    get_logging_engine().log_transaction(tx_log);
    println!("✓ Log de transacción realizado");

    // Test 2: Log de intento de KYC
    let kyc_log = KycAttemptLog {
        timestamp: Utc::now(),
        user_id: "user_test_001".to_string(),
        attempt_type: "document_upload".to_string(),
        status: "success".to_string(),
        error_message: None,
    };
    get_logging_engine().log_kyc_attempt(kyc_log);
    println!("✓ Log de intento de KYC realizado");

    // Test 3: Log de auditoría
    let audit_log = AuditLog {
        timestamp: Utc::now(),
        actor: "admin".to_string(),
        action: "create_curfew".to_string(),
        resource: "curfew_001".to_string(),
        outcome: "success".to_string(),
    };
    get_logging_engine().log_audit(audit_log);
    println!("✓ Log de auditoría realizado");

    // Test 4: Log de error
    let error = anyhow::anyhow!("Error de prueba para verificar stack trace");
    get_logging_engine().log_error(&error, "test_error_context");
    println!("✓ Log de error realizado");

    println!("\n✅ Todos los tests de logging completados exitosamente");
    println!("📁 Verificar logs en el directorio 'logs/'");
}
