//! Test de integración para Proof of Reserves
//!
//! Este script prueba el módulo Proof of Reserves con datos simulados.

use byebut_sidecar::modules::proof_of_reserves::ProofOfReservesEngine;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("=== Test de Integración: Proof of Reserves ===\n");

    // Crear engine con datos simulados
    let engine = ProofOfReservesEngine::new();
    println!("✓ Engine Proof of Reserves inicializado\n");

    // Test 1: Obtener Merkle root
    println!("--- Test 1: Obtener Merkle Root ---");
    let merkle_root = engine.get_merkle_root();
    println!("Merkle Root: {}", merkle_root);
    println!("Longitud: {} caracteres (SHA-256 = 64)\n", merkle_root.len());

    // Test 2: Obtener total de $BYE en custodia
    println!("--- Test 2: Obtener Total de $BYE en Custodia ---");
    let total = engine.get_total_balance();
    let total_formateado = total as f64 / 1_000_000_000_000_000_000.0;
    println!("Total (wei): {}", total);
    println!("Total ($BYE): {:.6} $BYE\n", total_formateado);

    // Test 3: Obtener distribución cold/hot
    println!("--- Test 3: Distribución Cold/Hot Storage ---");
    let distribution = engine.get_cold_hot_distribution();
    println!("Cold Storage: {} wei ({:.2}%)", distribution.cold_balance, distribution.cold_percentage);
    println!("Hot Storage: {} wei ({:.2}%)", distribution.hot_balance, distribution.hot_percentage);
    println!("Total: {} wei\n", distribution.total);

    // Test 4: Generar proof para un usuario
    println!("--- Test 4: Generar Merkle Proof para Usuario ---");
    let user_id = "user_001";
    match engine.generate_proof(user_id) {
        Ok(proof) => {
            println!("✓ Proof generado exitosamente para {}", user_id);
            println!("  Balance: {} wei", proof.balance);
            println!("  Índice: {}", proof.index);
            println!("  Proof length: {} hashes", proof.proof.len());
            println!("  Merkle Root: {}", proof.merkle_root);
        }
        Err(e) => {
            println!("✗ Error al generar proof: {}", e);
        }
    }
    println!();

    // Test 5: Verificar proof
    println!("--- Test 5: Verificar Merkle Proof ---");
    let proof = engine.generate_proof(user_id)?;
    match engine.verify_proof(&proof) {
        Ok(verificado) => {
            if verificado {
                println!("✓ Proof verificado exitosamente");
            } else {
                println!("✗ Proof inválido");
            }
        }
        Err(e) => {
            println!("✗ Error al verificar proof: {}", e);
        }
    }
    println!();

    // Test 6: Generar proofs para todos los usuarios
    println!("--- Test 6: Generar Proofs para Todos los Usuarios ---");
    let balances = engine.get_all_balances();
    println!("Total de usuarios: {}", balances.len());
    println!();

    for balance in &balances {
        match engine.generate_proof(&balance.user_id) {
            Ok(proof) => {
                let verified = engine.verify_proof(&proof).unwrap_or(false);
                println!(
                    "  {}: {} wei - Proof generado, verificado: {}",
                    balance.user_id, balance.balance, verified
                );
            }
            Err(e) => {
                println!("  {}: Error - {}", balance.user_id, e);
            }
        }
    }
    println!();

    // Test 7: Actualizar balance y verificar cambio en Merkle root
    println!("--- Test 7: Actualizar Balance y Verificar Cambio ---");
    let old_root = engine.get_merkle_root();
    println!("Merkle Root antes de actualización: {}", old_root);

    match engine.update_balance(user_id, 2_000_000_000_000_000_000) {
        Ok(_) => {
            println!("✓ Balance actualizado para {}", user_id);
        }
        Err(e) => {
            println!("✗ Error al actualizar balance: {}", e);
        }
    }

    let new_root = engine.get_merkle_root();
    println!("Merkle Root después de actualización: {}", new_root);

    if old_root != new_root {
        println!("✓ Merkle Root cambió correctamente");
    } else {
        println!("✗ Merkle Root no cambió (error)");
    }
    println!();

    // Test 8: Reconstruir Merkle tree
    println!("--- Test 8: Reconstruir Merkle Tree ---");
    match engine.rebuild_merkle_tree() {
        Ok(_) => {
            println!("✓ Merkle tree reconstruido exitosamente");
        }
        Err(e) => {
            println!("✗ Error al reconstruir Merkle tree: {}", e);
        }
    }
    println!();

    println!("=== Tests Completados ===");
    Ok(())
}
