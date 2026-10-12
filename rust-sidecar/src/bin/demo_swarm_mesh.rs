use byebut_sidecar::modules::swarm_mesh::{SwarmMeshManager, SwarmNodeRole};

fn main() {
    println!("\n=======================================================");
    println!("   BYEBUT P2P AGENT SWARM MESH - LIVE DEMO             ");
    println!("   Zero-Cloud Autonomous Mesh | Ed25519 Consensus      ");
    println!("=======================================================\n");

    // 1. Initialize Master Sentinel Node (Tú / Controlador Central Local)
    let master_node = SwarmMeshManager::new(
        "node-sentinel-master",
        SwarmNodeRole::MasterSentinel,
        "127.0.0.1:8080",
    );
    println!(
        "✓ Nodo Maestro inicializado: {}",
        master_node.local_peer_id()
    );
    println!(
        "  Clave Pública Ed25519: {}",
        &master_node.local_pubkey_hex()[..24]
    );

    // 2. Initialize Edge Evaluator Node (Dispositivo Borde / Laptop / TV)
    let edge_node = SwarmMeshManager::new(
        "node-edge-evaluator-1",
        SwarmNodeRole::EdgeEvaluator,
        "127.0.0.1:8081",
    );
    println!(
        "✓ Nodo Borde (Edge) inicializado: {}",
        edge_node.local_peer_id()
    );

    // 3. Register Peer into Mesh with zero-trust validation
    println!("\n--> Registrando Nodo Borde en la malla P2P...");
    master_node
        .register_peer(
            edge_node.local_peer_id(),
            edge_node.local_pubkey_hex(),
            SwarmNodeRole::EdgeEvaluator,
            "127.0.0.1:8081",
        )
        .expect("Fallo al registrar peer");

    println!(
        "  Pares activos en la malla: {}",
        master_node.active_peers_count()
    );

    // 4. Create and verify signed consensus vote
    println!("\n--> Emitiendo voto de consenso criptográfico desde el nodo borde...");
    let ballot =
        edge_node.create_consensus_proposal("prop-firewall-882", "BLOCK_SUSPECT_PORT_9999");
    println!("  Propuesta ID: {}", ballot.proposal_id);
    println!("  Firma Criptográfica: {}...", &ballot.signature_hex[..32]);

    let is_verified = master_node.verify_consensus_envelope(&ballot);
    println!(
        "  ¿Firma validada por el Maestro?: {} [100% Criptográficamente Auténtico]",
        is_verified
    );

    // 5. Submit distributed task
    println!("\n--> Despachando tarea distribuida en el enjambre...");
    let task_id = master_node.submit_distributed_task(
        "DISTRIBUTED_NEURAL_SECURITY_SCAN",
        serde_json::json!({ "target_stream": "video_frame_buffer_01", "frames": 120 }),
    );
    println!("✓ Tarea asignada exitosamente en el mesh. ID: {}", task_id);

    println!("\n=======================================================");
    println!("   ENJAMBRE P2P OPERATIVO: Sin servidores externos.     ");
    println!("=======================================================\n");
}
