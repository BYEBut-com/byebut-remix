//! Test de integración para Proof of Reserves
//!
//! Este script prueba el módulo Proof of Reserves con datos de demostración.

use byebut_sidecar::modules::proof_of_reserves::{ProofOfReservesEngine, UserBalance};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("=== Test de Integración: Proof of Reserves ===\n");

    // Crear engine e inicializar con datos demo
    let engine = ProofOfReservesEngine::new();
    engine.init_demo_data()?;
    println!("✓ Engine Proof of Reserves inicializado con datos demo\n");

    // Test 1: Obtener Merkle root
    println!("--- Test 1: Obtener Merkle Root ---");
    let merkle_root = engine.get_merkle_root().unwrap_or_default();
    println!("Merkle Root: {}", merkle_root);
    println!(
        "Longitud: {} caracteres (SHA-256 = 64)\n",
        merkle_root.len()
    );

    // Test 2: Obtener total de $BYE en custodia
    println!("--- Test 2: Obtener Total de $BYE en Custodia ---");
    let total = engine.get_total_balance();
    let total_formateado = total as f64 / 1_000_000_000_000_000_000.0;
    println!("Total (wei): {}", total);
    println!("Total ($BYE): {:.6} $BYE\n", total_formateado);

    // Test 3: Obtener distribución cold/hot
    println!("--- Test 3: Distribución Cold/Hot Storage ---");
    let distribution = engine.get_storage_distribution();
    println!(
        "Cold Storage: {} wei ({:.2}%)",
        distribution.cold_storage, distribution.cold_percentage
    );
    println!(
        "Hot Storage: {} wei ({:.2}%)",
        distribution.hot_storage, distribution.hot_percentage
    );
    println!("Total: {} wei\n", distribution.total_balance);

    // Test 4: Generar proof para un usuario
    println!("--- Test 4: Generar Merkle Proof para Usuario ---");
    let user_id = "user_001";
    match engine.generate_proof(user_id) {
        Ok(proof) => {
            println!("✓ Proof generado exitosamente para {}", user_id);
            println!("  Balance: {} wei", proof.balance);
            println!("  Proof length: {} hashes", proof.proof.len());
            println!("  Merkle Root: {}", proof.root);
        }
        Err(e) => {
            println!("✗ Error al generar proof: {}", e);
        }
    }
    println!();

    // Test 5: Verificar proof
    println!("--- Test 5: Verificar Merkle Proof ---");
    let proof = engine.generate_proof(user_id)?;
    if engine.verify_proof(&proof) {
        println!("✓ Proof verificado exitosamente");
    } else {
        println!("✗ Proof inválido");
    }
    println!();

    // Test 6: Generar proofs para todos los usuarios demo
    println!("--- Test 6: Generar Proofs para Todos los Usuarios ---");
    let state = engine.get_state()?;
    println!("Total de usuarios: {}", state.user_count);
    println!();

    for i in 1..=state.user_count {
        let uid = format!("user_{:03}", i);
        match engine.generate_proof(&uid) {
            Ok(proof) => {
                let verified = engine.verify_proof(&proof);
                println!(
                    "  {}: {} wei - Proof generado, verificado: {}",
                    uid, proof.balance, verified
                );
            }
            Err(e) => {
                println!("  {}: Error - {}", uid, e);
            }
        }
    }
    println!();

    // Test 7: Actualizar balance y verificar cambio en Merkle root
    println!("--- Test 7: Actualizar Balance y Verificar Cambio ---");
    let old_root = engine.get_merkle_root().unwrap_or_default();
    println!("Merkle Root antes de actualización: {}", old_root);

    // set_user_balance actualiza el mapa; rebuild con todos los balances
    let mut balances: Vec<UserBalance> = (1..=state.user_count)
        .map(|i| UserBalance {
            user_id: format!("user_{:03}", i),
            balance: engine
                .get_user_balance(&format!("user_{:03}", i))
                .unwrap_or(0),
        })
        .collect();
    for b in balances.iter_mut() {
        if b.user_id == user_id {
            b.balance = 2_000_000_000_000_000_000;
        }
    }
    engine.build_merkle_tree(&balances)?;
    println!("✓ Balance actualizado para {}", user_id);

    let new_root = engine.get_merkle_root().unwrap_or_default();
    println!("Merkle Root después de actualización: {}", new_root);

    if old_root != new_root {
        println!("✓ Merkle Root cambió correctamente");
    } else {
        println!("✗ Merkle Root no cambió (error)");
    }
    println!();

    // Test 8: Reconstruir Merkle tree
    println!("--- Test 8: Reconstruir Merkle Tree ---");
    match engine.build_merkle_tree(&balances) {
        Ok(root) => {
            println!("✓ Merkle tree reconstruido exitosamente: {}", root);
        }
        Err(e) => {
            println!("✗ Error al reconstruir Merkle tree: {}", e);
        }
    }
    println!();

    println!("=== Tests Completados ===");
    Ok(())
}
